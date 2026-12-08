import re
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel, Field, ValidationError

from core import db, new_id, now_iso, parse_date, require_admin, save_upload, get_settings, DEFAULT_SETTINGS, room_calendar, night_price
from notify import alert_payment_submitted, twilio_configured

router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or new_id()[:8]


@router.post("/upload")
async def upload(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    return {"path": await save_upload(file, "public", admin["id"])}


class RoomIn(BaseModel):
    name: str = Field(min_length=2)
    description: str = ""
    price_per_night: float = Field(ge=0)
    weekend_price: float = Field(0, ge=0)
    capacity: int = Field(2, ge=1, le=50)
    units: int = Field(1, ge=1, le=100)
    bed_type: str = ""
    size: str = ""
    amenities: list[str] = []
    images: list[str] = []
    active: bool = True
    sort_order: int = 0


class TourIn(BaseModel):
    name: str = Field(min_length=2)
    description: str = ""
    itinerary: str = ""
    price_per_person: float = Field(ge=0)
    duration: str = ""
    difficulty: str = "Easy"
    category: str = "Trek"
    max_group: int = Field(10, ge=1, le=500)
    dates: list[str] = []
    inclusions: list[str] = []
    images: list[str] = []
    active: bool = True
    sort_order: int = 0


class MenuIn(BaseModel):
    name: str = Field(min_length=2)
    description: str = ""
    price: float = Field(ge=0)
    category: str = "Lunch"
    veg: bool = True
    image: str = ""
    available: bool = True
    sort_order: int = 0


COLLECTIONS = {"rooms": RoomIn, "tours": TourIn, "menu": MenuIn}
COLL_NAME = {"rooms": "rooms", "tours": "tours", "menu": "menu_items"}


def _coll(kind: str):
    if kind not in COLLECTIONS:
        raise HTTPException(status_code=404, detail="Unknown section")
    return db[COLL_NAME[kind]]


def _validate(kind: str, payload: dict) -> dict:
    try:
        data = COLLECTIONS[kind](**payload).model_dump()
    except ValidationError as e:
        raise HTTPException(status_code=422, detail="; ".join(f"{'.'.join(map(str, err['loc']))}: {err['msg']}" for err in e.errors()))
    if kind == "tours":
        data["dates"] = sorted({parse_date(d).isoformat() for d in data["dates"]})
    if kind != "menu":
        data["slug"] = slugify(data["name"])
    return data


@router.get("/catalog/{kind}")
async def list_catalog(kind: str):
    return await _coll(kind).find({"deleted": {"$ne": True}}, {"_id": 0}).sort("sort_order", 1).to_list(500)


@router.post("/catalog/{kind}")
async def create_catalog(kind: str, payload: dict):
    coll = _coll(kind)
    data = _validate(kind, payload)
    if "slug" in data and await coll.find_one({"slug": data["slug"], "deleted": {"$ne": True}}):
        data["slug"] = f"{data['slug']}-{new_id()[:4]}"
    data.update({"id": new_id(), "created_at": now_iso(), "deleted": False})
    if kind == "rooms":
        data["blocked_dates"] = []
    await coll.insert_one(data)
    data.pop("_id", None)
    return data


@router.put("/catalog/{kind}/{item_id}")
async def update_catalog(kind: str, item_id: str, payload: dict):
    coll = _coll(kind)
    existing = await coll.find_one({"id": item_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Not found")
    data = _validate(kind, payload)
    if "slug" in data and await coll.find_one({"slug": data["slug"], "id": {"$ne": item_id}, "deleted": {"$ne": True}}):
        data["slug"] = existing.get("slug", data["slug"])
    await coll.update_one({"id": item_id}, {"$set": data})
    return await coll.find_one({"id": item_id}, {"_id": 0})


@router.delete("/catalog/{kind}/{item_id}")
async def delete_catalog(kind: str, item_id: str):
    flag = {"active": False} if kind != "menu" else {"available": False}
    await _coll(kind).update_one({"id": item_id}, {"$set": {"deleted": True, **flag}})
    return {"ok": True}


class BlockIn(BaseModel):
    dates: list[str]
    blocked: bool


@router.post("/rooms/{room_id}/block")
async def block_dates(room_id: str, body: BlockIn):
    if not await db.rooms.find_one({"id": room_id}):
        raise HTTPException(status_code=404, detail="Room not found")
    for d in [parse_date(x).isoformat() for x in body.dates]:
        await db.room_inventory.update_one({"room_id": room_id, "date": d}, {"$set": {"blocked": body.blocked, "updated_at": now_iso()}}, upsert=True)
    return {"ok": True}


@router.get("/inventory")
async def get_inventory(start: str, days: int = 14):
    s = parse_date(start)
    days = max(1, min(days, 62))
    dates = [(s + timedelta(days=i)).isoformat() for i in range(days)]
    settings = await get_settings()
    rooms = []
    async for r in db.rooms.find({"deleted": {"$ne": True}}, {"_id": 0}).sort("sort_order", 1):
        cal = await room_calendar(r, dates)
        for d, c in cal.items():
            c["price"] = night_price(r, d, settings, c["rate"])[0]
        rooms.append({"id": r["id"], "name": r["name"], "image": (r.get("images") or [""])[0], "units": r.get("units", 1),
                      "active": r.get("active", True), "price_per_night": r["price_per_night"], "days": cal})
    return {"dates": dates, "rooms": rooms}


class InventoryIn(BaseModel):
    room_ids: list[str] = Field(min_length=1)
    start: str
    end: str
    weekdays: list[int] = []
    inventory: int | None = Field(None, ge=0, le=100)
    rate: float | None = Field(None, ge=0)
    reset_rate: bool = False
    blocked: bool | None = None


@router.put("/inventory")
async def update_inventory(body: InventoryIn):
    s, e = parse_date(body.start), parse_date(body.end)
    if e < s or (e - s).days > 366:
        raise HTTPException(status_code=400, detail="Choose a date range of up to one year")
    upd = {"updated_at": now_iso()}
    if body.inventory is not None:
        upd["inventory"] = body.inventory
    if body.blocked is not None:
        upd["blocked"] = body.blocked
    if body.reset_rate:
        upd["rate"] = None
    elif body.rate is not None:
        upd["rate"] = body.rate
    if len(upd) == 1:
        raise HTTPException(status_code=400, detail="Nothing to update")
    if any(not 0 <= w <= 6 for w in body.weekdays):
        raise HTTPException(status_code=400, detail="Weekdays must be 0 (Mon) to 6 (Sun)")
    if await db.rooms.count_documents({"id": {"$in": body.room_ids}}) != len(set(body.room_ids)):
        raise HTTPException(status_code=404, detail="Room not found")
    dates = [(s + timedelta(days=i)).isoformat() for i in range((e - s).days + 1)]
    dates = [d for d in dates if not body.weekdays or date.fromisoformat(d).weekday() in body.weekdays]
    count = 0
    for rid in body.room_ids:
        for d in dates:
            await db.room_inventory.update_one({"room_id": rid, "date": d}, {"$set": upd}, upsert=True)
            count += 1
    return {"updated": count}


@router.get("/bookings")
async def admin_bookings(status: str | None = None, q: str | None = None):
    query = {}
    if status and status != "all":
        query["status"] = status
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"guest_name": rx}, {"booking_no": rx}, {"guest_phone": rx}, {"item_name": rx}, {"payment.reference": rx},
                        {"invoice_edit.invoice_no": rx}, {"invoice_edit.bill_to_name": rx}]
    return await db.bookings.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)


class StatusIn(BaseModel):
    status: str = Field(pattern="^(pending_payment|payment_submitted|confirmed|rejected|cancelled|checked_out)$")
    admin_note: str = ""
    settled: bool | None = None


@router.post("/bookings/{booking_id}/status")
async def set_booking_status(booking_id: str, body: StatusIn):
    upd = {"status": body.status, "admin_note": body.admin_note, "updated_at": now_iso()}
    if body.settled is not None:
        upd["settled"] = body.settled
    if body.status == "confirmed":
        upd["confirmed_at"] = now_iso()
    res = await db.bookings.update_one({"id": booking_id}, {"$set": upd})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Booking not found")
    return await db.bookings.find_one({"id": booking_id}, {"_id": 0})


class InvoiceItemIn(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    qty: float = Field(gt=0, le=1000)
    rate: float = Field(ge=0)


class InvoiceEditIn(BaseModel):
    invoice_no: str = Field("", max_length=40)
    invoice_date: str = ""
    bill_to_name: str = Field("", max_length=120)
    bill_to_phone: str = Field("", max_length=30)
    bill_to_email: str = Field("", max_length=120)
    bill_to_address: str = Field("", max_length=300)
    bill_to_gstin: str = Field("", max_length=20)
    extra_items: list[InvoiceItemIn] = []
    discount: float = Field(0, ge=0)
    tax_percent: float | None = Field(None, ge=0, le=100)
    paid: float | None = Field(None, ge=0)
    notes: str = Field("", max_length=1000)


@router.put("/bookings/{booking_id}/invoice")
async def edit_invoice(booking_id: str, body: InvoiceEditIn):
    data = body.model_dump()
    if data["invoice_date"]:
        data["invoice_date"] = parse_date(data["invoice_date"]).isoformat()
    data["updated_at"] = now_iso()
    res = await db.bookings.update_one({"id": booking_id}, {"$set": {"invoice_edit": data}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Booking not found")
    return {"ok": True}


@router.delete("/bookings/{booking_id}/invoice")
async def reset_invoice(booking_id: str):
    await db.bookings.update_one({"id": booking_id}, {"$unset": {"invoice_edit": ""}})
    return {"ok": True}


@router.get("/stats")
async def stats():
    today = date.today().isoformat()
    month = today[:7]
    month_rev = 0
    async for b in db.bookings.find({"status": {"$in": ["confirmed", "checked_out"]}}, {"_id": 0, "amount": 1, "check_in": 1, "tour_date": 1}):
        if (b.get("check_in") or b.get("tour_date") or "")[:7] == month:
            month_rev += b["amount"]
    return {
        "pending_payments": await db.bookings.count_documents({"status": "payment_submitted"}),
        "checkins_today": await db.bookings.count_documents({"type": "room", "check_in": today, "status": "confirmed"}),
        "active_rooms": await db.rooms.count_documents({"active": True, "deleted": {"$ne": True}}),
        "month_revenue": month_rev,
        "food_today": await db.food_orders.count_documents({"meal_date": today, "status": {"$in": ["placed", "preparing"]}}),
    }


@router.get("/food-orders")
async def admin_food_orders(meal_date: str | None = None, status: str | None = None, upcoming: bool = False):
    query = {}
    if meal_date:
        query["meal_date"] = meal_date
    elif upcoming:
        query["meal_date"] = {"$gte": date.today().isoformat()}
    if status and status != "all":
        query["status"] = status
    return await db.food_orders.find(query, {"_id": 0}).sort([("meal_date", -1), ("meal_time", 1)]).to_list(1000)


class FoodStatusIn(BaseModel):
    status: str = Field(pattern="^(placed|preparing|served|cancelled)$")


@router.post("/food-orders/{order_id}/status")
async def set_food_status(order_id: str, body: FoodStatusIn):
    res = await db.food_orders.update_one({"id": order_id}, {"$set": {"status": body.status}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"ok": True}


class ExpenseIn(BaseModel):
    date: str
    category: str = Field(min_length=1)
    description: str = ""
    amount: float = Field(gt=0)


@router.get("/expenses")
async def list_expenses(start: str | None = None, end: str | None = None):
    query = {"deleted": {"$ne": True}}
    if start and end:
        query["date"] = {"$gte": start, "$lte": end}
    return await db.expenses.find(query, {"_id": 0}).sort("date", -1).to_list(2000)


@router.post("/expenses")
async def add_expense(body: ExpenseIn):
    doc = {**body.model_dump(), "date": parse_date(body.date).isoformat(), "id": new_id(), "created_at": now_iso(), "deleted": False}
    await db.expenses.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str):
    await db.expenses.update_one({"id": expense_id}, {"$set": {"deleted": True}})
    return {"ok": True}


@router.get("/reports")
async def reports(start: str, end: str):
    s, e = parse_date(start).isoformat(), parse_date(end).isoformat()
    room = tour = food = 0
    months: dict[str, dict] = {}

    def bucket(d: str) -> dict:
        return months.setdefault(d[:7], {"month": d[:7], "rooms": 0, "tours": 0, "food": 0, "expenses": 0})

    valid_ids = set()
    async for b in db.bookings.find({"status": {"$in": ["confirmed", "checked_out"]}}, {"_id": 0}):
        valid_ids.add(b["id"])
        d = b.get("check_in") or b.get("tour_date")
        if d and s <= d <= e:
            key = "rooms" if b["type"] == "room" else "tours"
            bucket(d)[key] += b["amount"]
            if key == "rooms":
                room += b["amount"]
            else:
                tour += b["amount"]
    async for o in db.food_orders.find({"status": {"$ne": "cancelled"}, "meal_date": {"$gte": s, "$lte": e}}, {"_id": 0}):
        if o["booking_id"] not in valid_ids:
            continue
        bucket(o["meal_date"])["food"] += o["total"]
        food += o["total"]
    exp_total, by_cat = 0, {}
    async for x in db.expenses.find({"deleted": {"$ne": True}, "date": {"$gte": s, "$lte": e}}, {"_id": 0}):
        bucket(x["date"])["expenses"] += x["amount"]
        exp_total += x["amount"]
        by_cat[x["category"]] = by_cat.get(x["category"], 0) + x["amount"]
    series = sorted(months.values(), key=lambda m: m["month"])
    for m in series:
        m["income"] = m["rooms"] + m["tours"] + m["food"]
        m["profit"] = m["income"] - m["expenses"]
    income = room + tour + food
    return {"start": s, "end": e, "room_income": room, "tour_income": tour, "food_income": food, "income": income,
            "expenses": exp_total, "profit": income - exp_total, "expense_by_category": by_cat, "monthly": series}


@router.get("/guests")
async def guests():
    return await db.users.find({"role": "guest"}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(2000)


@router.post("/alerts/test")
async def test_alert():
    sample = {"booking_no": "TEST0000", "guest_name": "Test Guest", "guest_phone": "", "type": "room", "item_name": "Sample room",
              "check_in": date.today().isoformat(), "check_out": date.today().isoformat(), "amount": 0, "pay_amount": 0,
              "payment": {"reference": "TEST"}}
    results = await alert_payment_submitted(sample, test=True)
    if not results:
        raise HTTPException(status_code=400, detail="Add an alert email or WhatsApp number first, then save settings")
    return {"results": results, "whatsapp_ready": twilio_configured()}


@router.get("/alerts")
async def alert_logs():
    logs = await db.alert_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(20)
    return {"logs": logs, "whatsapp_ready": twilio_configured()}


@router.put("/settings")
async def update_settings(payload: dict):
    clean = {k: v for k, v in payload.items() if k in DEFAULT_SETTINGS}
    if "tax_percent" in clean:
        try:
            clean["tax_percent"] = max(float(clean["tax_percent"] or 0), 0)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Tax % must be a number")
    for k in ("breakfast_slots", "lunch_slots", "dinner_slots"):
        if k in clean and not isinstance(clean[k], list):
            raise HTTPException(status_code=400, detail=f"{k} must be a list")
    if "weekend_days" in clean:
        if not isinstance(clean["weekend_days"], list) or any(isinstance(d, bool) or not isinstance(d, int) or not 0 <= d <= 6 for d in clean["weekend_days"]):
            raise HTTPException(status_code=400, detail="Weekend days must be weekday numbers 0-6")
        clean["weekend_days"] = sorted(set(clean["weekend_days"]))
    if "seasons" in clean:
        seasons = []
        for s in clean["seasons"] or []:
            try:
                start, end = parse_date(s["start"]).isoformat(), parse_date(s["end"]).isoformat()
                pct = float(s.get("percent") or 0)
            except (KeyError, TypeError, ValueError):
                raise HTTPException(status_code=400, detail="Each season needs a start date, end date and % increase")
            if end < start or not 1 <= pct <= 500:
                raise HTTPException(status_code=400, detail=f"Check season '{s.get('name', '')}': end after start, % between 1 and 500")
            seasons.append({"name": str(s.get("name") or "Season")[:60], "start": start, "end": end, "percent": pct})
        clean["seasons"] = sorted(seasons, key=lambda x: x["start"])
    await db.settings.update_one({"key": "site"}, {"$set": clean}, upsert=True)
    return await get_settings()
