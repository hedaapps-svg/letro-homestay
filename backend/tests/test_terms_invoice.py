# Iteration 4: booking terms acceptance, terms settings, invoice edit/reset, block dates
from datetime import date, timedelta

import pytest
import requests

from conftest import BASE_URL, CREATED, mdb

TODAY = date.today()
STATE = {}


def ds(n):
    return (TODAY + timedelta(days=40 + n)).isoformat()


@pytest.fixture(scope="module")
def room(admin):
    r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json={"name": "TEST_Terms Room", "price_per_night": 1000, "capacity": 2, "units": 1, "active": True, "images": []})
    assert r.status_code == 200, r.text
    d = r.json()
    CREATED["rooms"].append(d["id"])
    return d


@pytest.fixture(scope="module", autouse=True)
def restore_settings():
    before = mdb.settings.find_one({"key": "site"}, {"_id": 0}) or {}
    yield
    unset = {k: "" for k in ("booking_terms", "house_rules") if k not in before}
    if unset:
        mdb.settings.update_one({"key": "site"}, {"$unset": unset})
    setb = {k: before[k] for k in ("booking_terms", "house_rules") if k in before}
    if setb:
        mdb.settings.update_one({"key": "site"}, {"$set": setb})


# Terms & rules settings
class TestTermsSettings:
    def test_defaults_present(self):
        s = requests.get(f"{BASE_URL}/api/settings").json()
        assert s["booking_terms"] and s["house_rules"]

    def test_admin_save_terms(self, admin):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"booking_terms": "TEST_TERMS line", "house_rules": "TEST_RULES line"})
        assert r.status_code == 200
        s = requests.get(f"{BASE_URL}/api/settings").json()
        assert s["booking_terms"] == "TEST_TERMS line" and s["house_rules"] == "TEST_RULES line"

    def test_guest_cannot_save(self, guest_a):
        r = guest_a.put(f"{BASE_URL}/api/admin/settings", json={"booking_terms": "hack"})
        assert r.status_code == 403

    def test_sitemap_has_terms(self):
        r = requests.get(f"{BASE_URL}/api/sitemap.xml")
        assert r.status_code == 200 and "/terms" in r.text


# Booking requires accept_terms
class TestAcceptTerms:
    def test_without_terms_400(self, guest_a, room):
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "room_id": room["id"], "check_in": ds(0), "check_out": ds(1), "guests": 1})
        assert r.status_code == 400 and "accept" in r.json()["detail"]
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": False, "room_id": room["id"], "check_in": ds(0), "check_out": ds(1), "guests": 1})
        assert r.status_code == 400

    def test_tour_without_terms_400(self, guest_a):
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "tour", "tour_id": "x", "tour_date": ds(0), "guests": 1})
        assert r.status_code == 400

    def test_with_terms_ok(self, guest_a, room):
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(0), "check_out": ds(2), "guests": 1})
        assert r.status_code == 200, r.text
        b = r.json()
        CREATED["bookings"].append(b["id"])
        assert b["terms_accepted_at"]
        STATE["booking"] = b
        g = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}").json()
        assert g["terms_accepted_at"] == b["terms_accepted_at"]


# Invoice edit / reset
class TestInvoiceEdit:
    def test_original_invoice(self, guest_a):
        b = STATE["booking"]
        inv = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").json()
        assert inv["invoice_no"] == b["booking_no"]
        assert inv["subtotal"] == b["amount"]
        STATE["orig"] = inv

    def test_guest_cannot_edit(self, guest_a, guest_b):
        b = STATE["booking"]
        assert guest_a.put(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice", json={"invoice_no": "X"}).status_code == 403
        assert guest_a.delete(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice").status_code == 403
        assert guest_b.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").status_code == 404

    def test_admin_edit_and_totals(self, admin, guest_a):
        b = STATE["booking"]
        body = {"invoice_no": "TEST-INV-1", "invoice_date": ds(-5), "bill_to_name": "TEST Corp", "bill_to_phone": "1111111111",
                "bill_to_email": "test_corp@example.com", "bill_to_address": "Addr 1", "bill_to_gstin": "22AAAAA0000A1Z5",
                "extra_items": [{"description": "Bonfire", "qty": 2, "rate": 250}], "discount": 100, "tax_percent": 12, "paid": 500, "notes": "TEST note"}
        r = admin.put(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice", json=body)
        assert r.status_code == 200, r.text
        inv = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").json()
        assert inv["invoice_no"] == "TEST-INV-1" and inv["invoice_date"] == ds(-5)
        assert inv["bill_to"]["name"] == "TEST Corp" and inv["bill_to"]["gstin"] == "22AAAAA0000A1Z5"
        sub = b["amount"] + 500 - 100
        assert inv["extras_total"] == 500 and inv["subtotal"] == sub
        assert inv["tax"] == round(sub * 0.12, 2) and inv["grand_total"] == round(sub * 1.12, 2)
        assert inv["paid"] == 500 and inv["balance"] == round(sub * 1.12 - 500, 2)
        assert inv["notes"] == "TEST note"

    def test_edit_validation(self, admin):
        b = STATE["booking"]
        assert admin.put(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice", json={"discount": -1}).status_code == 422
        assert admin.put(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice", json={"extra_items": [{"description": "", "qty": 1, "rate": 1}]}).status_code == 422
        assert admin.put(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice", json={"invoice_date": "bad"}).status_code in (400, 422)
        assert admin.put(f"{BASE_URL}/api/admin/bookings/nonexistent/invoice", json={}).status_code == 404

    def test_reset(self, admin, guest_a):
        b = STATE["booking"]
        assert admin.delete(f"{BASE_URL}/api/admin/bookings/{b['id']}/invoice").status_code == 200
        inv = guest_a.get(f"{BASE_URL}/api/bookings/{b['id']}/invoice").json()
        assert inv["invoice_no"] == b["booking_no"] and inv["subtotal"] == STATE["orig"]["subtotal"] and inv["extra_items"] == []


# Block / unblock via bulk inventory
class TestBlockDates:
    def test_block_then_unblock(self, admin, guest_a, room):
        r = admin.put(f"{BASE_URL}/api/admin/inventory", json={"room_ids": [room["id"]], "start": ds(10), "end": ds(12), "blocked": True})
        assert r.status_code == 200 and r.json()["updated"] == 3
        av = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(10), "days": 3}).json()
        assert all(av["dates"][ds(i)] == "blocked" for i in (10, 11, 12))
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(10), "check_out": ds(11), "guests": 1})
        assert r.status_code == 409
        r = admin.put(f"{BASE_URL}/api/admin/inventory", json={"room_ids": [room["id"]], "start": ds(10), "end": ds(12), "blocked": False})
        assert r.status_code == 200
        av = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(10), "days": 3}).json()
        assert all(av["dates"][ds(i)] == "available" for i in (10, 11, 12))
