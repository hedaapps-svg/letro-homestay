import io
import asyncio
import base64
import random
import hashlib

from PIL import Image, ImageDraw, ImageFont
from datetime import datetime, timezone, timedelta, date

from fastapi import APIRouter, Depends, HTTPException, Header, Query, Request
from fastapi.responses import Response, FileResponse
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr

from core import (
    db, new_id, now_iso, parse_date, nights_between, hash_password, verify_password, create_token,
    public_user, get_current_user, user_from_token, get_settings, get_object, night_price, quote_room, room_calendar,
)

router = APIRouter(prefix="/api")

CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _hash(s: str) -> str:
    return hashlib.sha256(s.strip().upper().encode()).hexdigest()


def _captcha_png(text: str) -> str:
    w, h = 180, 60
    img = Image.new("RGB", (w, h), (243, 238, 230))
    draw = ImageDraw.Draw(img)
    colors = [(27, 77, 62), (14, 52, 40), (192, 108, 58), (28, 29, 26)]
    for _ in range(40):
        x, y = random.randint(0, w), random.randint(0, h)
        draw.ellipse([x, y, x + 2, y + 2], fill=(90, 96, 88))
    for i, ch in enumerate(text):
        font = ImageFont.load_default(size=random.randint(30, 36))
        glyph = Image.new("RGBA", (44, 50), (0, 0, 0, 0))
        ImageDraw.Draw(glyph).text((8, 4), ch, font=font, fill=random.choice(colors))
        glyph = glyph.rotate(random.randint(-30, 30), resample=Image.BICUBIC, expand=False)
        img.paste(glyph, (8 + i * 33 + random.randint(-3, 3), random.randint(0, 10)), glyph)
    for _ in range(5):
        draw.line([(random.randint(0, w), random.randint(0, h)), (random.randint(0, w), random.randint(0, h))], fill=random.choice(colors), width=random.choice([1, 2]))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


@router.get("/captcha")
async def captcha():
    text = "".join(random.choice(CAPTCHA_CHARS) for _ in range(5))
    cid = new_id()
    await db.captchas.insert_one({"id": cid, "answer": _hash(text), "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()})
    return {"captcha_id": cid, "image": _captcha_png(text)}


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.]+$")
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=6, max_length=100)
    captcha_id: str
    captcha_answer: str


class LoginIn(BaseModel):
    username: str
    password: str


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=100)


@router.post("/auth/register")
async def register(body: RegisterIn):
    cap = await db.captchas.find_one_and_delete({"id": body.captcha_id})
    if not cap or cap["expires_at"] < now_iso() or cap["answer"] != _hash(body.captcha_answer):
        raise HTTPException(status_code=400, detail="Captcha is incorrect or expired. Please try the new code.")
    username = body.username.strip().lower()
    email = body.email.lower()
    if await db.users.find_one({"username": username}):
        raise HTTPException(status_code=400, detail="This username is already taken")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    user = {"id": new_id(), "username": username, "name": body.name.strip(), "email": email, "phone": body.phone.strip(),
            "password_hash": hash_password(body.password), "role": "guest", "created_at": now_iso()}
    await db.users.insert_one(user)
    return {"token": create_token(user["id"], "guest"), "user": public_user(user)}


@router.post("/auth/login")
async def login(body: LoginIn, request: Request):
    username = body.username.strip().lower()
    key = f"{username}|{request.headers.get('x-forwarded-for', request.client.host if request.client else '').split(',')[0].strip()}"
    attempt = await db.login_attempts.find_one({"username": key}) or {}
    if attempt.get("locked_until", "") > now_iso():
        raise HTTPException(status_code=429, detail="Too many failed attempts. Try again in 15 minutes.")
    user = await db.users.find_one({"$or": [{"username": username}, {"email": username}]}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        fails = attempt.get("fails", 0) + 1
        upd = {"fails": fails}
        if fails >= 5:
            upd = {"fails": 0, "locked_until": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()}
        await db.login_attempts.update_one({"username": key}, {"$set": upd}, upsert=True)
        raise HTTPException(status_code=401, detail="Wrong username or password")
    await db.login_attempts.delete_one({"username": key})
    return {"token": create_token(user["id"], user["role"]), "user": public_user(user)}


@router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


@router.post("/auth/change-password")
async def change_password(body: PasswordIn, user: dict = Depends(get_current_user)):
    if not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is wrong")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    return {"ok": True}


@router.get("/settings")
async def public_settings():
    return await get_settings()


@router.get("/rooms")
async def list_rooms():
    return await db.rooms.find({"active": True}, {"_id": 0, "blocked_dates": 0}).sort("sort_order", 1).to_list(200)


@router.get("/rooms/{slug}")
async def get_room(slug: str):
    room = await db.rooms.find_one({"$or": [{"slug": slug}, {"id": slug}], "active": True}, {"_id": 0, "blocked_dates": 0})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


@router.get("/rooms/{room_id}/availability")
async def room_availability(room_id: str, start: str, days: int = Query(62, ge=1, le=370)):
    room = await db.rooms.find_one({"id": room_id}, {"_id": 0})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    s = parse_date(start)
    dates = nights_between(s, s + timedelta(days=days))
    cal = await room_calendar(room, dates)
    settings = await get_settings()
    today = date.today().isoformat()
    out = {}
    for d in dates:
        c = cal[d]
        if d < today:
            out[d] = "past"
        elif c["blocked"] or (c["total"] == 0 and c["booked"] == 0):
            out[d] = "blocked"
        elif c["left"] <= 0:
            out[d] = "booked"
        else:
            out[d] = "available"
    return {"room_id": room_id, "units": room.get("units", 1), "dates": out, "left": {d: cal[d]["left"] for d in dates},
            "prices": {d: night_price(room, d, settings, cal[d]["rate"])[0] for d in dates}}


@router.get("/rooms/{room_id}/quote")
async def room_quote(room_id: str, check_in: str, check_out: str):
    room = await db.rooms.find_one({"id": room_id, "active": True}, {"_id": 0})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    ci, co = parse_date(check_in), parse_date(check_out)
    if co <= ci or (co - ci).days > 60:
        raise HTTPException(status_code=400, detail="Choose a valid date range")
    nights = nights_between(ci, co)
    return quote_room(room, nights, await get_settings(), await room_calendar(room, nights))


@router.get("/tours")
async def list_tours():
    return await db.tours.find({"active": True}, {"_id": 0}).sort("sort_order", 1).to_list(200)


async def tour_seats_left(tour: dict, tour_date: str, exclude_id: str | None = None) -> int:
    hold_cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    q = {"type": "tour", "tour_id": tour["id"], "tour_date": tour_date,
         "$or": [{"status": {"$in": ["payment_submitted", "confirmed", "checked_out"]}},
                 {"status": "pending_payment", "created_at": {"$gte": hold_cutoff}}]}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    booked = 0
    async for b in db.bookings.find(q, {"_id": 0, "guests": 1}):
        booked += b.get("guests", 1)
    return max(tour.get("max_group", 10) - booked, 0)


@router.get("/tours/{slug}")
async def get_tour(slug: str):
    tour = await db.tours.find_one({"$or": [{"slug": slug}, {"id": slug}], "active": True}, {"_id": 0})
    if not tour:
        raise HTTPException(status_code=404, detail="Tour not found")
    today = date.today().isoformat()
    tour["date_seats"] = {d: await tour_seats_left(tour, d) for d in sorted(tour.get("dates", [])) if d >= today}
    return tour


@router.get("/menu")
async def list_menu():
    return await db.menu_items.find({"available": True}, {"_id": 0}).sort([("category", 1), ("sort_order", 1)]).to_list(500)


@router.get("/files/{path:path}")
async def serve_file(path: str, auth: str | None = Query(None), authorization: str | None = Header(None)):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="File not found")
    if record["visibility"] != "public":
        token = auth or (authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None)
        user = await user_from_token(token)
        if not user or (user["role"] != "admin" and user["id"] != record["owner_id"]):
            raise HTTPException(status_code=403, detail="Not allowed")
    data, ctype = await asyncio.to_thread(get_object, path)
    headers = {"Cache-Control": "public, max-age=604800" if record["visibility"] == "public" else "private, no-store"}
    return Response(content=data, media_type=record.get("content_type", ctype), headers=headers)


DOWNLOADS_DIR = Path(__file__).parent.parent / "downloads"
DOWNLOAD_FILES = {"website": "letro_website.zip", "database": "letro_database.zip"}


@router.get("/downloads/{name}")
async def download_backup(name: str, auth: str | None = Query(None)):
    user = await user_from_token(auth)
    if not user or user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin sign-in required")
    path = DOWNLOADS_DIR / DOWNLOAD_FILES.get(name, "")
    if name not in DOWNLOAD_FILES or not path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path, media_type="application/zip", filename=path.name)


@router.get("/sitemap.xml")
async def sitemap():
    s = await get_settings()
    base = s["site_url"].rstrip("/")
    urls = ["/", "/rooms", "/tours", "/menu", "/terms"]
    urls += [f"/rooms/{r['slug']}" async for r in db.rooms.find({"active": True}, {"_id": 0, "slug": 1})]
    urls += [f"/tours/{t['slug']}" async for t in db.tours.find({"active": True}, {"_id": 0, "slug": 1})]
    today = date.today().isoformat()
    body = "".join(f"<url><loc>{base}{u}</loc><lastmod>{today}</lastmod><changefreq>weekly</changefreq><priority>{'1.0' if u == '/' else '0.8'}</priority></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
    return Response(content=xml, media_type="application/xml")
