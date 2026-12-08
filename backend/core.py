import os
import asyncio
import uuid
import logging
from datetime import datetime, timezone, timedelta, date
from pathlib import Path

import bcrypt
import jwt
import requests
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Header
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(Path(__file__).parent / ".env")

logger = logging.getLogger("letro")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
APP_PREFIX = "letro"

ACTIVE_BOOKING_STATUSES = ["pending_payment", "payment_submitted", "confirmed", "checked_out"]
PENDING_HOLD_HOURS = 24


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def parse_date(s: str) -> date:
    try:
        return date.fromisoformat(s)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"Invalid date: {s}")


def nights_between(check_in: date, check_out: date) -> list[str]:
    return [(check_in + timedelta(days=i)).isoformat() for i in range((check_out - check_in).days)]


# ---------- auth ----------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


def create_token(user_id: str, role: str) -> str:
    payload = {"sub": user_id, "role": role, "exp": datetime.now(timezone.utc) + timedelta(days=7)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "username", "name", "email", "phone", "role", "created_at")}


async def user_from_token(token: str | None) -> dict | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        return None
    return await db.users.find_one({"id": payload.get("sub")}, {"_id": 0})


async def get_current_user(authorization: str | None = Header(None)) -> dict:
    token = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None
    user = await user_from_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in")
    return user


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access only")
    return user


# ---------- storage ----------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
_storage_key = None


def init_storage(force: bool = False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(), "Content-Type": content_type}, data=data, timeout=120)
    if resp.status_code == 404:
        resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(True), "Content-Type": content_type}, data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> tuple[bytes, str]:
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
MAX_UPLOAD = 8 * 1024 * 1024


async def save_upload(file, visibility: str, owner_id: str) -> str:
    ctype = (file.content_type or "").lower()
    if ctype not in IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP or GIF images are allowed")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(status_code=400, detail="Image must be under 8 MB")
    path = f"{APP_PREFIX}/{visibility}/{owner_id}/{new_id()}.{IMAGE_TYPES[ctype]}"
    result = await asyncio.to_thread(put_object, path, data, ctype)
    await db.files.insert_one({
        "id": new_id(), "storage_path": result["path"], "visibility": visibility, "owner_id": owner_id,
        "content_type": ctype, "original_filename": file.filename, "size": len(data),
        "is_deleted": False, "created_at": now_iso(),
    })
    return result["path"]


# ---------- settings ----------
DEFAULT_SETTINGS = {
    "name": "Letro Farmstay",
    "tagline": "A Himalayan farmstay in the Sangti Valley",
    "about": "Wake up to the sound of the Sangti river, walk through our organic farm, and come home to warm farm-fresh meals. [Edit this description in Admin → Settings]",
    "address": "C833+GVQ Letro Farm stay, Sangti, Arunachal Pradesh 790101, India",
    "phone": "[+91 phone number]",
    "whatsapp": "",
    "email": "[email address]",
    "gstin": "",
    "map_link": "https://maps.app.goo.gl/ZL1wvw6YayE3gTHf6",
    "map_embed": "https://maps.google.com/maps?q=Letro%20Farm%20stay%20Sangti%20Arunachal%20Pradesh&z=14&output=embed",
    "latitude": "",
    "longitude": "",
    "logo": "",
    "hero_image": "/images/hero.jpg",
    "site_url": "https://letrosangti.com",
    "check_in_time": "12:00",
    "check_out_time": "10:00",
    "tax_percent": 0,
    "currency": "INR",
    "bank_account_name": "[Account holder name]",
    "bank_account_number": "[Account number]",
    "bank_ifsc": "[IFSC code]",
    "bank_name": "[Bank name]",
    "bank_branch": "[Branch]",
    "upi_id": "[yourname@upi]",
    "upi_qr": "",
    "payment_note": "Pay the full amount to the account below, then upload a screenshot with the transaction reference number. We confirm your booking after checking the payment.",
    "breakfast_slots": ["07:30", "08:00", "08:30", "09:00"],
    "lunch_slots": ["12:30", "13:00", "13:30", "14:00"],
    "dinner_slots": ["19:00", "19:30", "20:00", "20:30"],
    "invoice_footer": "Thank you for staying with us. Tashi Delek!",
    "seo_title": "Letro Farmstay, Sangti Valley | Homestay, Treks & Farm Food in Arunachal Pradesh",
    "seo_description": "Book your stay at Letro Farmstay in Sangti Valley near Dirang, Arunachal Pradesh. Cosy farm rooms, guided treks and tours, and organic home-cooked meals. Book online.",
    "seo_keywords": "Sangti Valley homestay, Letro Farmstay, Dirang homestay, Arunachal Pradesh farmstay, Sangti treks, West Kameng stay",
    "og_image": "/images/hero.jpg",
    "google_site_verification": "",
    "alert_emails": "",
    "alert_email_enabled": True,
    "alert_whatsapp": "",
    "alert_whatsapp_enabled": True,
    "weekend_days": [],
    "seasons": [],
    "about_title": "Stay on a working Himalayan farm",
    "about_image_1": "/images/farm1.jpg",
    "about_image_2": "/images/farm2.jpg",
    "rooms_title": "Rooms",
    "rooms_sub": "Simple, warm rooms with valley and river views.",
    "tours_title": "Treks & tours",
    "tours_sub": "Guided walks and treks starting from our doorstep.",
    "food_title": "Farm food, added to your room bill",
    "food_text": "Pre-order breakfast, lunch or dinner for a time that suits you. It goes straight onto your stay invoice.",
    "food_image": "/images/food1.jpg",
    "steps_title": "How booking works",
    "step1_title": "Pick your dates",
    "step1_text": "Choose a room or trek and see live availability.",
    "step2_title": "Pay by UPI or bank",
    "step2_text": "Scan our UPI QR or transfer to our bank account.",
    "step3_title": "Upload & get confirmed",
    "step3_text": "Send the screenshot and reference number. We confirm and you get your invoice.",
    "location_title": "Find us",
    "menu_title": "Farm food menu",
    "menu_intro": "Staying with us? Pre-order a meal for your chosen time. It is added to your room bill.",
    "auth_image": "/images/hero.jpg",
    "footer_text": "",
    "booking_terms": "[Sample - edit in Admin > Settings > Terms & rules]\n- Full payment is needed to confirm the booking.\n- Bookings are confirmed after we verify your payment screenshot.\n- Cancellation and refund policy: [write your policy here].\n- Valid photo ID is required at check-in for every guest.",
    "house_rules": "[Sample - edit in Admin > Settings > Terms & rules]\n- Check-in from 12:00, check-out by 10:00.\n- Please respect quiet hours after 22:00.\n- No smoking inside the rooms.\n- Please take care of the farm, animals and plants.",
}


async def get_settings() -> dict:
    doc = await db.settings.find_one({"key": "site"}, {"_id": 0}) or {}
    return {**DEFAULT_SETTINGS, **{k: v for k, v in doc.items() if k != "key"}}


def night_price(room: dict, d: str, settings: dict, override: float | None = None) -> tuple[float, str]:
    if override is not None:
        return round(float(override), 2), "Room charges"
    base, label = room["price_per_night"], "Room charges"
    if room.get("weekend_price") and date.fromisoformat(d).weekday() in settings.get("weekend_days", []):
        base, label = room["weekend_price"], "Weekend nights"
    pct, season = 0.0, ""
    for s in settings.get("seasons", []):
        if s.get("start") and s.get("end") and s["start"] <= d <= s["end"] and float(s.get("percent") or 0) > pct:
            pct, season = float(s["percent"]), s.get("name") or "Season"
    if pct:
        label = f"{label} - {season} (+{pct:g}%)"
    return round(base * (1 + pct / 100), 2), label


def quote_room(room: dict, nights: list[str], settings: dict, cal: dict | None = None) -> dict:
    lines: dict[tuple, dict] = {}
    total = 0.0
    for d in nights:
        price, label = night_price(room, d, settings, (cal or {}).get(d, {}).get("rate"))
        total += price
        line = lines.setdefault((label, price), {"label": label, "rate": price, "nights": 0})
        line["nights"] += 1
    return {"nights": len(nights), "total": round(total, 2), "lines": list(lines.values())}


async def room_booked_counts(room_id: str, dates: list[str], exclude_id: str | None = None) -> dict[str, int]:
    if not dates:
        return {}
    hold_cutoff = (datetime.now(timezone.utc) - timedelta(hours=PENDING_HOLD_HOURS)).isoformat()
    q = {
        "type": "room", "room_id": room_id,
        "check_in": {"$lt": max(dates) + "~"}, "check_out": {"$gt": min(dates)},
        "$or": [
            {"status": {"$in": ["payment_submitted", "confirmed", "checked_out"]}},
            {"status": "pending_payment", "created_at": {"$gte": hold_cutoff}},
        ],
    }
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    counts = {d: 0 for d in dates}
    async for b in db.bookings.find(q, {"_id": 0, "check_in": 1, "check_out": 1, "units": 1}):
        for d in nights_between(parse_date(b["check_in"]), parse_date(b["check_out"])):
            if d in counts:
                counts[d] += b.get("units", 1)
    return counts


async def room_calendar(room: dict, dates: list[str], exclude_id: str | None = None) -> dict[str, dict]:
    counts = await room_booked_counts(room["id"], dates, exclude_id)
    inv = {}
    if dates:
        async for doc in db.room_inventory.find({"room_id": room["id"], "date": {"$gte": min(dates), "$lte": max(dates)}}, {"_id": 0}):
            inv[doc["date"]] = doc
    legacy_blocked = set(room.get("blocked_dates", []))
    out = {}
    for d in dates:
        doc = inv.get(d, {})
        total = doc["inventory"] if doc.get("inventory") is not None else room.get("units", 1)
        booked = counts.get(d, 0)
        out[d] = {"total": total, "booked": booked, "left": max(total - booked, 0),
                  "blocked": bool(doc.get("blocked")) if "blocked" in doc else d in legacy_blocked, "rate": doc.get("rate")}
    return out


def unavailable_nights(cal: dict[str, dict]) -> list[str]:
    return [d for d, c in cal.items() if c["blocked"] or c["left"] <= 0]
