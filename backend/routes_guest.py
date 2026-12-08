import random
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel, Field

from core import db, new_id, now_iso, parse_date, nights_between, get_current_user, get_settings, save_upload, quote_room, room_calendar, unavailable_nights
from notify import fire_payment_alert
from routes_public import tour_seats_left

router = APIRouter(prefix="/api")


class BookingIn(BaseModel):
    type: str = Field(pattern="^(room|tour)$")
    room_id: str | None = None
    tour_id: str | None = None
    check_in: str | None = None
    check_out: str | None = None
    tour_date: str | None = None
    guests: int = Field(1, ge=1, le=50)
    notes: str = Field("", max_length=1000)
    accept_terms: bool = False


def booking_no() -> str:
    return f"LF{date.today().strftime('%y%m%d')}{random.randint(1000, 9999)}"


async def own_booking(booking_id: str, user: dict) -> dict:
    b = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not b or (user["role"] != "admin" and b["user_id"] != user["id"]):
        raise HTTPException(status_code=404, detail="Booking not found")
    return b


@router.post("/bookings")
async def create_booking(body: BookingIn, user: dict = Depends(get_current_user)):
    if not body.accept_terms:
        raise HTTPException(status_code=400, detail="Please read and accept the booking terms and house rules")
    base = {"id": new_id(), "booking_no": booking_no(), "user_id": user["id"], "guest_name": user["name"], "terms_accepted_at": now_iso(),
            "guest_email": user["email"], "guest_phone": user["phone"], "guests": body.guests, "notes": body.notes,
            "status": "pending_payment", "payment": None, "created_at": now_iso(), "type": body.type, "units": 1}
    today = date.today()
    if body.type == "room":
        room = await db.rooms.find_one({"id": body.room_id, "active": True}, {"_id": 0})
        if not room:
            raise HTTPException(status_code=404, detail="Room not found")
        ci, co = parse_date(body.check_in), parse_date(body.check_out)
        if ci < today or co <= ci:
            raise HTTPException(status_code=400, detail="Choose a valid check-in and check-out date")
        if body.guests > room.get("capacity", 2):
            raise HTTPException(status_code=400, detail=f"This room fits up to {room.get('capacity', 2)} guests")
        nights = nights_between(ci, co)
        cal = await room_calendar(room, nights)
        unavailable = unavailable_nights(cal)
        if unavailable:
            raise HTTPException(status_code=409, detail=f"Not available on: {', '.join(unavailable)}")
        q = quote_room(room, nights, await get_settings(), cal)
        base.update({"room_id": room["id"], "item_name": room["name"], "check_in": ci.isoformat(), "check_out": co.isoformat(),
                     "nights": len(nights), "unit_price": room["price_per_night"], "amount": q["total"], "price_lines": q["lines"]})
    else:
        tour = await db.tours.find_one({"id": body.tour_id, "active": True}, {"_id": 0})
        if not tour:
            raise HTTPException(status_code=404, detail="Tour not found")
        if body.tour_date not in tour.get("dates", []) or body.tour_date < today.isoformat():
            raise HTTPException(status_code=400, detail="Choose one of the available tour dates")
        if await tour_seats_left(tour, body.tour_date) < body.guests:
            raise HTTPException(status_code=409, detail="Not enough seats left on this date")
        base.update({"tour_id": tour["id"], "item_name": tour["name"], "tour_date": body.tour_date,
                     "unit_price": tour["price_per_person"], "amount": tour["price_per_person"] * body.guests})
    settings = await get_settings()
    base["tax_percent"] = float(settings.get("tax_percent") or 0)
    base["pay_amount"] = round(base["amount"] * (1 + base["tax_percent"] / 100), 2)
    await db.bookings.insert_one(base)
    base.pop("_id", None)
    return base


@router.get("/bookings/mine")
async def my_bookings(user: dict = Depends(get_current_user)):
    return await db.bookings.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@router.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, user: dict = Depends(get_current_user)):
    return await own_booking(booking_id, user)


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str, user: dict = Depends(get_current_user)):
    b = await own_booking(booking_id, user)
    if b["status"] != "pending_payment":
        raise HTTPException(status_code=400, detail="Only unpaid bookings can be cancelled online. Please contact us.")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "cancelled"}})
    return {"ok": True}


async def check_still_available(b: dict) -> None:
    if b["type"] == "room":
        room = await db.rooms.find_one({"id": b["room_id"]}, {"_id": 0}) or {}
        nights = nights_between(parse_date(b["check_in"]), parse_date(b["check_out"]))
        if unavailable_nights(await room_calendar(room or {"id": b["room_id"], "units": 0}, nights, exclude_id=b["id"])):
            raise HTTPException(status_code=409, detail="Sorry, these dates were taken meanwhile. Please make a new booking.")
    else:
        tour = await db.tours.find_one({"id": b["tour_id"]}, {"_id": 0}) or {"id": b["tour_id"], "max_group": 0}
        if await tour_seats_left(tour, b["tour_date"], exclude_id=b["id"]) < b["guests"]:
            raise HTTPException(status_code=409, detail="Sorry, the seats were taken meanwhile. Please make a new booking.")


@router.post("/bookings/{booking_id}/payment")
async def submit_payment(booking_id: str, reference: str = Form(..., min_length=4, max_length=60),
                         method: str = Form("UPI"), screenshot: UploadFile = File(...), user: dict = Depends(get_current_user)):
    b = await own_booking(booking_id, user)
    if b["status"] not in ("pending_payment", "rejected"):
        raise HTTPException(status_code=400, detail="Payment already submitted for this booking")
    await check_still_available(b)
    path = await save_upload(screenshot, "private", b["user_id"])
    payment = {"reference": reference.strip(), "method": method, "screenshot": path, "submitted_at": now_iso()}
    await db.bookings.update_one({"id": booking_id}, {"$set": {"payment": payment, "status": "payment_submitted", "admin_note": ""}})
    updated = {**b, "payment": payment, "status": "payment_submitted"}
    fire_payment_alert(updated)
    return updated


class FoodItemIn(BaseModel):
    menu_item_id: str
    qty: int = Field(ge=1, le=50)


class FoodOrderIn(BaseModel):
    booking_id: str
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner)$")
    meal_date: str
    meal_time: str
    items: list[FoodItemIn] = Field(min_length=1)
    notes: str = Field("", max_length=500)


@router.post("/food-orders")
async def create_food_order(body: FoodOrderIn, user: dict = Depends(get_current_user)):
    b = await own_booking(body.booking_id, user)
    if b["type"] != "room" or b["status"] not in ("payment_submitted", "confirmed"):
        raise HTTPException(status_code=400, detail="Food can be ordered for an active room booking only")
    if not (b["check_in"] <= body.meal_date <= b["check_out"]) or body.meal_date < date.today().isoformat():
        raise HTTPException(status_code=400, detail="Meal date must be within your stay")
    settings = await get_settings()
    if body.meal_time not in settings.get(f"{body.meal_type}_slots", []):
        raise HTTPException(status_code=400, detail="Choose one of the listed meal times")
    items, total = [], 0
    for it in body.items:
        m = await db.menu_items.find_one({"id": it.menu_item_id, "available": True}, {"_id": 0})
        if not m:
            raise HTTPException(status_code=400, detail="A menu item is no longer available")
        items.append({"menu_item_id": m["id"], "name": m["name"], "price": m["price"], "qty": it.qty})
        total += m["price"] * it.qty
    order = {"id": new_id(), "user_id": b["user_id"], "booking_id": b["id"], "booking_no": b["booking_no"], "guest_name": b["guest_name"],
             "room_name": b["item_name"], "meal_type": body.meal_type, "meal_date": body.meal_date, "meal_time": body.meal_time,
             "items": items, "total": total, "notes": body.notes, "status": "placed", "created_at": now_iso()}
    await db.food_orders.insert_one(order)
    order.pop("_id", None)
    return order


@router.get("/food-orders/mine")
async def my_food_orders(user: dict = Depends(get_current_user)):
    return await db.food_orders.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.post("/food-orders/{order_id}/cancel")
async def cancel_food_order(order_id: str, user: dict = Depends(get_current_user)):
    o = await db.food_orders.find_one({"id": order_id, "user_id": user["id"]}, {"_id": 0})
    if not o or o["status"] != "placed":
        raise HTTPException(status_code=400, detail="This order can no longer be cancelled")
    await db.food_orders.update_one({"id": order_id}, {"$set": {"status": "cancelled"}})
    return {"ok": True}


@router.get("/bookings/{booking_id}/invoice")
async def invoice(booking_id: str, user: dict = Depends(get_current_user)):
    b = await own_booking(booking_id, user)
    s = await get_settings()
    ed = b.get("invoice_edit") or {}
    food = await db.food_orders.find({"booking_id": booking_id, "status": {"$ne": "cancelled"}}, {"_id": 0}).sort("meal_date", 1).to_list(500)
    food_total = sum(o["total"] for o in food)
    extras = ed.get("extra_items") or []
    extras_total = round(sum(x["qty"] * x["rate"] for x in extras), 2)
    discount = float(ed.get("discount") or 0)
    subtotal = round(max(b["amount"] + food_total + extras_total - discount, 0), 2)
    tax_pct = ed["tax_percent"] if ed.get("tax_percent") is not None else b.get("tax_percent", float(s.get("tax_percent") or 0))
    tax = round(subtotal * tax_pct / 100, 2)
    grand = round(subtotal + tax, 2)
    if ed.get("paid") is not None:
        paid = float(ed["paid"])
    else:
        paid = grand if b.get("settled") else (b.get("pay_amount", b["amount"]) if b["status"] in ("confirmed", "checked_out") else 0)
    bill_to = {"name": ed.get("bill_to_name") or b["guest_name"], "phone": ed.get("bill_to_phone") or b.get("guest_phone", ""),
               "email": ed.get("bill_to_email") or b.get("guest_email", ""), "address": ed.get("bill_to_address", ""), "gstin": ed.get("bill_to_gstin", "")}
    return {"booking": b, "food_orders": food, "food_total": food_total, "extra_items": extras, "extras_total": extras_total,
            "discount": discount, "subtotal": subtotal, "tax": tax, "tax_percent": tax_pct, "grand_total": grand, "paid": paid,
            "balance": round(max(grand - paid, 0), 2), "invoice_no": ed.get("invoice_no") or b["booking_no"],
            "invoice_date": ed.get("invoice_date") or b["created_at"][:10], "bill_to": bill_to, "notes": ed.get("notes", ""), "edit": ed,
            "settings": {k: s[k] for k in ("name", "address", "phone", "email", "gstin", "logo", "invoice_footer", "site_url", "upi_id")}}
