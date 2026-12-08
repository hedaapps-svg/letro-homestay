# Letro Farmstay API regression tests: auth/captcha, rooms availability & booking overlap, payment, admin, tours, food, invoice, reports, SEO
from datetime import date, timedelta

import requests
import pytest

from conftest import BASE_URL, CREATED, make_captcha, png_bytes, register_guest, mdb

TODAY = date.today()
STATE = {}


# ---------- Auth & captcha ----------
class TestAuth:
    def test_captcha_endpoint(self):
        r = requests.get(f"{BASE_URL}/api/captcha")
        assert r.status_code == 200
        d = r.json()
        assert d["captcha_id"] and d["image"].startswith("data:image/png;base64,")

    def test_register_wrong_captcha_rejected(self):
        body = {"name": "TEST X", "username": "test_wrongcap", "email": "test_wrongcap@example.com", "phone": "9999999999",
                "password": "test1234", "captcha_id": make_captcha("ABCDE"), "captcha_answer": "ZZZZZ"}
        r = requests.post(f"{BASE_URL}/api/auth/register", json=body)
        assert r.status_code == 400
        assert "Captcha" in r.json()["detail"]

    def test_register_login_me(self, guest_a):
        me = guest_a.get(f"{BASE_URL}/api/auth/me").json()
        assert me["username"] == guest_a.user["username"] and me["role"] == "guest"
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": guest_a.user["username"].upper(), "password": "test1234"})
        assert r.status_code == 200 and r.json()["user"]["id"] == me["id"]

    def test_duplicate_username(self, guest_a):
        body = {"name": "TEST X", "username": guest_a.user["username"], "email": "test_other123@example.com", "phone": "9999999999",
                "password": "test1234", "captcha_id": make_captcha("ABCDE"), "captcha_answer": "ABCDE"}
        r = requests.post(f"{BASE_URL}/api/auth/register", json=body)
        assert r.status_code == 400

    def test_admin_login_and_guest_forbidden(self, admin, guest_a):
        assert admin.get(f"{BASE_URL}/api/auth/me").json()["role"] == "admin"
        for p in ["/api/admin/bookings", "/api/admin/stats", "/api/admin/catalog/rooms", "/api/admin/guests"]:
            assert guest_a.get(f"{BASE_URL}{p}").status_code == 403, p
            assert requests.get(f"{BASE_URL}{p}").status_code == 401, p


# ---------- Rooms, availability, overlap, block ----------
class TestRoomsBooking:
    def test_admin_create_test_room(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json={"name": "TEST_Room Overlap", "price_per_night": 1000, "capacity": 2,
                                                                      "units": 1, "amenities": ["Wi-Fi"], "images": [], "active": True})
        assert r.status_code == 200, r.text
        room = r.json()
        CREATED["rooms"].append(room["id"])
        STATE["room"] = room
        pub = requests.get(f"{BASE_URL}/api/rooms/{room['slug']}")
        assert pub.status_code == 200 and pub.json()["price_per_night"] == 1000
        assert "blocked_dates" not in pub.json()

    def test_book_room_pending(self, guest_a):
        room = STATE["room"]
        ci, co = TODAY + timedelta(days=10), TODAY + timedelta(days=12)
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ci.isoformat(),
                                                            "check_out": co.isoformat(), "guests": 2})
        assert r.status_code == 200, r.text
        b = r.json()
        CREATED["bookings"].append(b["id"])
        assert b["status"] == "pending_payment" and b["nights"] == 2 and b["amount"] == 2000
        STATE["booking"] = b
        av = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ci.isoformat(), "days": 3}).json()
        assert av["dates"][ci.isoformat()] == "booked" and av["dates"][co.isoformat()] == "available"

    def test_overlap_409(self, guest_b):
        room = STATE["room"]
        r = guest_b.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"],
                                                            "check_in": (TODAY + timedelta(days=11)).isoformat(),
                                                            "check_out": (TODAY + timedelta(days=13)).isoformat(), "guests": 1})
        assert r.status_code == 409
        # adjacent (check-in on previous check-out) allowed
        r2 = guest_b.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"],
                                                             "check_in": (TODAY + timedelta(days=12)).isoformat(),
                                                             "check_out": (TODAY + timedelta(days=13)).isoformat(), "guests": 1})
        assert r2.status_code == 200, r2.text
        CREATED["bookings"].append(r2.json()["id"])
        STATE["booking_b"] = r2.json()

    def test_capacity_and_invalid_dates(self, guest_b):
        room = STATE["room"]
        r = guest_b.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": (TODAY + timedelta(days=30)).isoformat(),
                                                            "check_out": (TODAY + timedelta(days=31)).isoformat(), "guests": 5})
        assert r.status_code == 400
        r = guest_b.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": (TODAY - timedelta(days=1)).isoformat(),
                                                            "check_out": (TODAY + timedelta(days=1)).isoformat(), "guests": 1})
        assert r.status_code == 400

    def test_block_dates(self, admin, guest_b):
        room = STATE["room"]
        d = (TODAY + timedelta(days=20)).isoformat()
        r = admin.post(f"{BASE_URL}/api/admin/rooms/{room['id']}/block", json={"dates": [d], "blocked": True})
        assert r.status_code == 200 and r.json()["ok"] is True
        av = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": d, "days": 1}).json()
        assert av["dates"][d] == "blocked"
        r = guest_b.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": d,
                                                            "check_out": (TODAY + timedelta(days=21)).isoformat(), "guests": 1})
        assert r.status_code == 409
        r = admin.post(f"{BASE_URL}/api/admin/rooms/{room['id']}/block", json={"dates": [d], "blocked": False})
        assert r.status_code == 200
        av = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": d, "days": 1}).json()
        assert av["dates"][d] == "available"


# ---------- Payment + private screenshot + admin approve/reject ----------
class TestPayment:
    def test_payment_requires_image(self, guest_a):
        b = STATE["booking"]
        r = guest_a.post(f"{BASE_URL}/api/bookings/{b['id']}/payment", data={"reference": "TESTREF1"},
                         files={"screenshot": ("a.txt", b"hello", "text/plain")})
        assert r.status_code == 400

    def test_submit_payment(self, guest_a):
        b = STATE["booking"]
        r = guest_a.post(f"{BASE_URL}/api/bookings/{b['id']}/payment", data={"reference": "TESTREF123", "method": "UPI"},
                         files={"screenshot": ("s.png", png_bytes(), "image/png")})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "payment_submitted" and d["payment"]["reference"] == "TESTREF123"
        STATE["shot"] = d["payment"]["screenshot"]
        g = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}").json()
        assert g["status"] == "payment_submitted"

    def test_private_screenshot_access(self, guest_a, guest_b, admin):
        path = STATE["shot"]
        url = f"{BASE_URL}/api/files/{path}"
        assert requests.get(url).status_code == 403
        tok_b = guest_b.headers["Authorization"][7:]
        assert requests.get(url, params={"auth": tok_b}).status_code == 403
        tok_a = guest_a.headers["Authorization"][7:]
        ra = requests.get(url, params={"auth": tok_a})
        assert ra.status_code == 200 and ra.headers["content-type"].startswith("image/png")
        tok_admin = admin.headers["Authorization"][7:]
        assert requests.get(url, params={"auth": tok_admin}).status_code == 200

    def test_guest_b_cannot_see_booking_a(self, guest_b):
        assert guest_b.get(f"{BASE_URL}/api/bookings/{STATE['booking']['id']}").status_code == 404

    def test_admin_filter_and_approve(self, admin):
        lst = admin.get(f"{BASE_URL}/api/admin/bookings", params={"status": "payment_submitted"}).json()
        assert any(x["id"] == STATE["booking"]["id"] for x in lst)
        r = admin.post(f"{BASE_URL}/api/admin/bookings/{STATE['booking']['id']}/status", json={"status": "confirmed"})
        assert r.status_code == 200 and r.json()["status"] == "confirmed" and r.json().get("confirmed_at")

    def test_reject_and_repay(self, admin, guest_b):
        b = STATE["booking_b"]
        guest_b.post(f"{BASE_URL}/api/bookings/{b['id']}/payment", data={"reference": "TESTREFB1"},
                     files={"screenshot": ("s.png", png_bytes(), "image/png")})
        r = admin.post(f"{BASE_URL}/api/admin/bookings/{b['id']}/status", json={"status": "rejected", "admin_note": "TEST not received"})
        assert r.json()["status"] == "rejected"
        r = guest_b.post(f"{BASE_URL}/api/bookings/{b['id']}/payment", data={"reference": "TESTREFB2"},
                         files={"screenshot": ("s.png", png_bytes(), "image/png")})
        assert r.status_code == 200 and r.json()["status"] == "payment_submitted"


# ---------- Tours ----------
class TestTours:
    def test_tour_booking_seats(self, guest_a):
        tours = requests.get(f"{BASE_URL}/api/tours").json()
        assert len(tours) >= 1
        t = requests.get(f"{BASE_URL}/api/tours/{tours[0]['slug']}").json()
        d = list(t["date_seats"].keys())[-1]
        before = t["date_seats"][d]
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "tour", "accept_terms": True, "tour_id": t["id"], "tour_date": d, "guests": 2})
        assert r.status_code == 200, r.text
        CREATED["bookings"].append(r.json()["id"])
        assert r.json()["status"] == "pending_payment" and r.json()["amount"] == t["price_per_person"] * 2
        after = requests.get(f"{BASE_URL}/api/tours/{t['slug']}").json()["date_seats"][d]
        assert after == before - 2
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "tour", "accept_terms": True, "tour_id": t["id"], "tour_date": d, "guests": after + 1})
        assert r.status_code == 409
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "tour", "accept_terms": True, "tour_id": t["id"], "tour_date": "2099-01-01", "guests": 1})
        assert r.status_code == 400


# ---------- Food orders ----------
class TestFood:
    def test_food_rules_and_order(self, guest_a, admin):
        menu = requests.get(f"{BASE_URL}/api/menu").json()
        assert len(menu) >= 1
        s = requests.get(f"{BASE_URL}/api/settings").json()
        b = STATE["booking"]  # confirmed
        mdate = (TODAY + timedelta(days=10)).isoformat()
        # out of stay date
        r = guest_a.post(f"{BASE_URL}/api/food-orders", json={"booking_id": b["id"], "meal_type": "lunch", "meal_date": (TODAY + timedelta(days=15)).isoformat(),
                                                               "meal_time": s["lunch_slots"][0], "items": [{"menu_item_id": menu[0]["id"], "qty": 1}]})
        assert r.status_code == 400
        # bad slot
        r = guest_a.post(f"{BASE_URL}/api/food-orders", json={"booking_id": b["id"], "meal_type": "lunch", "meal_date": mdate,
                                                               "meal_time": "03:00", "items": [{"menu_item_id": menu[0]["id"], "qty": 1}]})
        assert r.status_code == 400
        r = guest_a.post(f"{BASE_URL}/api/food-orders", json={"booking_id": b["id"], "meal_type": "dinner", "meal_date": mdate,
                                                               "meal_time": s["dinner_slots"][0], "items": [{"menu_item_id": menu[0]["id"], "qty": 2}]})
        assert r.status_code == 200, r.text
        o = r.json()
        CREATED["food_orders"].append(o["id"])
        assert o["total"] == menu[0]["price"] * 2 and o["status"] == "placed"
        STATE["food"] = o
        assert any(x["id"] == o["id"] for x in guest_a.get(f"{BASE_URL}/api/food-orders/mine").json())
        assert any(x["id"] == o["id"] for x in admin.get(f"{BASE_URL}/api/admin/food-orders").json())
        r = admin.post(f"{BASE_URL}/api/admin/food-orders/{o['id']}/status", json={"status": "preparing"})
        assert r.status_code == 200

    def test_food_not_allowed_pending(self, guest_a):
        # tour booking / pending booking not allowed
        tb = [x for x in guest_a.get(f"{BASE_URL}/api/bookings/mine").json() if x["type"] == "tour"][0]
        menu = requests.get(f"{BASE_URL}/api/menu").json()
        r = guest_a.post(f"{BASE_URL}/api/food-orders", json={"booking_id": tb["id"], "meal_type": "lunch", "meal_date": TODAY.isoformat(),
                                                               "meal_time": "13:00", "items": [{"menu_item_id": menu[0]["id"], "qty": 1}]})
        assert r.status_code == 400


# ---------- Invoice ----------
class TestInvoice:
    def test_invoice_and_settle(self, guest_a, admin, guest_b):
        b = STATE["booking"]
        inv = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").json()
        assert inv["settings"]["name"] and inv["settings"]["address"]
        assert inv["food_total"] == STATE["food"]["total"]
        assert inv["subtotal"] == b["amount"] + STATE["food"]["total"]
        assert inv["paid"] == b["amount"] and inv["balance"] > 0
        assert guest_b.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").status_code == 404
        r = admin.post(f"{BASE_URL}/api/admin/bookings/{b['id']}/status", json={"status": "checked_out", "settled": True})
        assert r.status_code == 200
        inv2 = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").json()
        assert inv2["balance"] == 0 and inv2["paid"] == inv2["grand_total"]


# ---------- Admin catalog CRUD ----------
class TestCatalog:
    def test_upload_public(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/upload", files={"file": ("p.png", png_bytes(), "image/png")})
        assert r.status_code == 200, r.text
        path = r.json()["path"]
        f = mdb.files.find_one({"storage_path": path})
        CREATED["files"].append(f["id"])
        assert requests.get(f"{BASE_URL}/api/files/{path}").status_code == 200
        STATE["img"] = path

    def test_room_update_and_soft_delete(self, admin):
        room = STATE["room"]
        payload = {k: room[k] for k in ("name", "description", "capacity", "units", "amenities", "active")}
        payload.update({"price_per_night": 1500, "images": [f"/api/files/{STATE['img']}"]})
        r = admin.put(f"{BASE_URL}/api/admin/catalog/rooms/{room['id']}", json=payload)
        assert r.status_code == 200 and r.json()["price_per_night"] == 1500
        assert requests.get(f"{BASE_URL}/api/rooms/{room['slug']}").json()["price_per_night"] == 1500
        assert admin.delete(f"{BASE_URL}/api/admin/catalog/rooms/{room['id']}").status_code == 200
        assert requests.get(f"{BASE_URL}/api/rooms/{room['slug']}").status_code == 404
        assert all(x["id"] != room["id"] for x in requests.get(f"{BASE_URL}/api/rooms").json())
        assert mdb.rooms.find_one({"id": room["id"]}) is not None

    def test_tour_crud(self, admin):
        d = (TODAY + timedelta(days=40)).isoformat()
        r = admin.post(f"{BASE_URL}/api/admin/catalog/tours", json={"name": "TEST_Tour", "price_per_person": 999, "dates": [d], "max_group": 5})
        assert r.status_code == 200, r.text
        t = r.json()
        CREATED["tours"].append(t["id"])
        pub = requests.get(f"{BASE_URL}/api/tours/{t['slug']}").json()
        assert pub["date_seats"] == {d: 5}
        admin.delete(f"{BASE_URL}/api/admin/catalog/tours/{t['id']}")
        assert requests.get(f"{BASE_URL}/api/tours/{t['slug']}").status_code == 404

    def test_menu_crud(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/catalog/menu", json={"name": "TEST_Dish", "price": 99, "category": "Lunch"})
        m = r.json()
        CREATED["menu_items"].append(m["id"])
        assert any(x["id"] == m["id"] for x in requests.get(f"{BASE_URL}/api/menu").json())
        admin.delete(f"{BASE_URL}/api/admin/catalog/menu/{m['id']}")
        assert all(x["id"] != m["id"] for x in requests.get(f"{BASE_URL}/api/menu").json())

    def test_invalid_payload(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json={"name": "X"})
        assert r.status_code in (400, 422), r.status_code


# ---------- Reports & expenses ----------
class TestReports:
    def test_expenses_and_profit(self, admin):
        start, end = TODAY.isoformat(), (TODAY + timedelta(days=60)).isoformat()
        base = admin.get(f"{BASE_URL}/api/admin/reports", params={"start": start, "end": end}).json()
        r = admin.post(f"{BASE_URL}/api/admin/expenses", json={"date": (TODAY + timedelta(days=1)).isoformat(), "category": "TEST_cat", "amount": 500})
        assert r.status_code == 200
        CREATED["expenses"].append(r.json()["id"])
        rep = admin.get(f"{BASE_URL}/api/admin/reports", params={"start": start, "end": end}).json()
        assert rep["expenses"] == base["expenses"] + 500
        assert rep["profit"] == rep["income"] - rep["expenses"]
        assert rep["room_income"] >= 2000  # our checked-out booking
        admin.delete(f"{BASE_URL}/api/admin/expenses/{r.json()['id']}")
        rep2 = admin.get(f"{BASE_URL}/api/admin/reports", params={"start": start, "end": end}).json()
        assert rep2["expenses"] == base["expenses"]


# ---------- Settings & SEO ----------
class TestSettingsSeo:
    def test_settings_roundtrip(self, admin):
        orig = requests.get(f"{BASE_URL}/api/settings").json()
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"upi_id": "test_upi@okaxis", "bogus_key": 1})
        assert r.status_code == 200 and r.json()["upi_id"] == "test_upi@okaxis" and "bogus_key" not in r.json()
        assert requests.get(f"{BASE_URL}/api/settings").json()["upi_id"] == "test_upi@okaxis"
        assert admin.put(f"{BASE_URL}/api/admin/settings", json={"tax_percent": "abc"}).status_code == 400
        admin.put(f"{BASE_URL}/api/admin/settings", json={"upi_id": orig["upi_id"]})
        assert requests.get(f"{BASE_URL}/api/settings").json()["upi_id"] == orig["upi_id"]

    def test_sitemap_robots(self):
        r = requests.get(f"{BASE_URL}/api/sitemap.xml")
        assert r.status_code == 200 and "xml" in r.headers["content-type"]
        rooms = requests.get(f"{BASE_URL}/api/rooms").json()
        assert all(f"/rooms/{x['slug']}" in r.text for x in rooms)
        rb = requests.get(f"{BASE_URL}/robots.txt")
        assert rb.status_code == 200 and "Sitemap" in rb.text
        print(rb.text)
