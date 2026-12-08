# Iteration 2: weekend/festival pricing, quotes, price_lines, payment alerts (email+whatsapp), content settings
import time
from datetime import date, timedelta

import pytest
import requests

from conftest import BASE_URL, CREATED, mdb, png_bytes

STATE = {}
START_TS = None


def _monday_ahead(days=40):
    d = date.today() + timedelta(days=days)
    return d + timedelta(days=(7 - d.weekday()) % 7)


@pytest.fixture(scope="module", autouse=True)
def restore_settings():
    global START_TS
    from datetime import datetime, timezone
    START_TS = datetime.now(timezone.utc).isoformat()
    yield
    # restore settings doc exactly as requested by main agent
    mdb.settings.replace_one({"key": "site"}, {"key": "site", "upi_id": "[yourname@upi]"}, upsert=True)
    nos = [STATE.get("booking", {}).get("booking_no"), "TEST0000"]
    mdb.alert_logs.delete_many({"booking_no": {"$in": [n for n in nos if n]}, "created_at": {"$gte": START_TS}})


# ---------- pricing settings validation ----------
class TestPricingSettings:
    def test_create_room_with_weekend_price(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json={"name": "TEST_Room Weekend", "price_per_night": 1000,
                                                                      "weekend_price": 1500, "capacity": 2, "units": 1})
        assert r.status_code == 200, r.text
        room = r.json()
        CREATED["rooms"].append(room["id"])
        assert room["weekend_price"] == 1500
        STATE["room"] = room
        pub = requests.get(f"{BASE_URL}/api/rooms/{room['slug']}").json()
        assert pub.get("weekend_price") == 1500

    def test_invalid_season_end_before_start(self, admin):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"seasons": [{"name": "Bad", "start": "2027-02-10", "end": "2027-02-01", "percent": 20}]})
        assert r.status_code == 400 and "end after start" in r.json()["detail"]

    def test_invalid_season_missing_date(self, admin):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"seasons": [{"name": "Bad", "start": "", "end": "2027-02-01", "percent": 20}]})
        assert r.status_code == 400

    def test_invalid_season_percent(self, admin):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"seasons": [{"name": "Bad", "start": "2027-02-01", "end": "2027-02-03", "percent": 900}]})
        assert r.status_code == 400

    def test_invalid_weekend_days(self, admin):
        assert admin.put(f"{BASE_URL}/api/admin/settings", json={"weekend_days": [7]}).status_code == 400
        assert admin.put(f"{BASE_URL}/api/admin/settings", json={"weekend_days": "fri"}).status_code == 400

    def test_save_pricing(self, admin):
        mon = _monday_ahead()
        STATE["mon"] = mon
        wed, thu, fri = mon + timedelta(2), mon + timedelta(3), mon + timedelta(4)
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"weekend_days": [5, 4, 4], "seasons": [
            {"name": "TEST_B", "start": thu.isoformat(), "end": fri.isoformat(), "percent": 50},
            {"name": "TEST_A", "start": wed.isoformat(), "end": thu.isoformat(), "percent": "20"},
        ]})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["weekend_days"] == [4, 5]
        assert [s["name"] for s in d["seasons"]] == ["TEST_A", "TEST_B"]  # sorted by start
        assert d["seasons"][0]["percent"] == 20.0
        pub = requests.get(f"{BASE_URL}/api/settings").json()
        assert pub["weekend_days"] == [4, 5] and len(pub["seasons"]) == 2


# ---------- quote / availability / booking ----------
class TestQuoteAndBooking:
    EXPECTED = [1000, 1000, 1200, 1500, 2250, 1500, 1000]  # Mon..Sun nights

    def test_quote(self):
        mon = STATE["mon"]
        r = requests.get(f"{BASE_URL}/api/rooms/{STATE['room']['id']}/quote",
                         params={"check_in": mon.isoformat(), "check_out": (mon + timedelta(7)).isoformat()})
        assert r.status_code == 200, r.text
        q = r.json()
        assert q["nights"] == 7 and q["total"] == sum(self.EXPECTED)
        assert sum(l["nights"] for l in q["lines"]) == 7
        assert sum(l["rate"] * l["nights"] for l in q["lines"]) == sum(self.EXPECTED)
        rates = sorted(l["rate"] for l in q["lines"])
        assert rates == [1000, 1200, 1500, 1500, 2250]  # Room charges, A, B(base), weekend(Sat), weekend+B
        labels = " | ".join(l["label"] for l in q["lines"])
        assert "Weekend nights" in labels and "TEST_B (+50%)" in labels and "TEST_A (+20%)" in labels

    def test_quote_invalid(self):
        mon = STATE["mon"].isoformat()
        assert requests.get(f"{BASE_URL}/api/rooms/{STATE['room']['id']}/quote", params={"check_in": mon, "check_out": mon}).status_code == 400
        assert requests.get(f"{BASE_URL}/api/rooms/nope/quote", params={"check_in": mon, "check_out": mon}).status_code == 404

    def test_availability_prices(self):
        mon = STATE["mon"]
        r = requests.get(f"{BASE_URL}/api/rooms/{STATE['room']['id']}/availability", params={"start": mon.isoformat(), "days": 7})
        assert r.status_code == 200
        prices = r.json()["prices"]
        assert [prices[(mon + timedelta(i)).isoformat()] for i in range(7)] == self.EXPECTED

    def test_booking_amount_and_lines(self, guest_a):
        mon = STATE["mon"]
        r = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": STATE["room"]["id"], "check_in": mon.isoformat(),
                                                          "check_out": (mon + timedelta(7)).isoformat(), "guests": 2})
        assert r.status_code == 200, r.text
        b = r.json()
        CREATED["bookings"].append(b["id"])
        STATE["booking"] = b
        assert b["amount"] == sum(self.EXPECTED) and b["pay_amount"] == sum(self.EXPECTED)
        assert len(b["price_lines"]) == 5

    def test_existing_booking_keeps_price(self, admin, guest_a):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"weekend_days": [], "seasons": []})
        assert r.status_code == 200
        b = guest_a.get(f"{BASE_URL}/api/bookings/{STATE['booking']['id']}").json()
        assert b["amount"] == sum(self.EXPECTED) and len(b["price_lines"]) == 5
        inv = guest_a.get(f"{BASE_URL}/api/bookings/{STATE['booking']['id']}/invoice").json()
        assert inv["booking"]["amount"] == sum(self.EXPECTED) and inv["grand_total"] == sum(self.EXPECTED)
        # new quote now flat
        mon = STATE["mon"]
        q = requests.get(f"{BASE_URL}/api/rooms/{STATE['room']['id']}/quote",
                         params={"check_in": mon.isoformat(), "check_out": (mon + timedelta(7)).isoformat()}).json()
        assert q["total"] == 7000 and len(q["lines"]) == 1


# ---------- alerts ----------
class TestAlerts:
    def test_alerts_admin_only(self, guest_a):
        assert guest_a.get(f"{BASE_URL}/api/admin/alerts").status_code == 403
        assert requests.post(f"{BASE_URL}/api/admin/alerts/test").status_code == 401

    def test_test_alert_no_recipients(self, admin):
        admin.put(f"{BASE_URL}/api/admin/settings", json={"alert_emails": "", "alert_whatsapp": ""})
        r = admin.post(f"{BASE_URL}/api/admin/alerts/test")
        assert r.status_code == 400 and "Add an alert email" in r.json()["detail"]

    def test_payment_upload_triggers_alerts(self, admin, guest_a):
        r = admin.put(f"{BASE_URL}/api/admin/settings", json={"alert_emails": "delivered@resend.dev", "alert_whatsapp": "+91 99999 00000",
                                                              "alert_email_enabled": True, "alert_whatsapp_enabled": True})
        assert r.status_code == 200
        b = STATE["booking"]
        t0 = time.time()
        r = guest_a.post(f"{BASE_URL}/api/bookings/{b['id']}/payment", data={"reference": "TESTREF777", "method": "UPI"},
                         files={"screenshot": ("s.png", png_bytes(), "image/png")})
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "payment_submitted"
        assert time.time() - t0 < 15
        logs = []
        for _ in range(20):
            logs = list(mdb.alert_logs.find({"booking_no": b["booking_no"]}, {"_id": 0}))
            if len(logs) >= 2:
                break
            time.sleep(1)
        by = {l["channel"]: l for l in logs}
        assert "email" in by and by["email"]["ok"] is True, logs
        assert by["email"]["kind"] == "payment_submitted"
        assert "whatsapp" in by and by["whatsapp"]["ok"] is False and by["whatsapp"]["detail"] == "Twilio keys not added yet"

    def test_alert_logs_endpoint(self, admin):
        r = admin.get(f"{BASE_URL}/api/admin/alerts")
        assert r.status_code == 200
        d = r.json()
        assert d["whatsapp_ready"] is False
        assert any(l["booking_no"] == STATE["booking"]["booking_no"] for l in d["logs"])

    def test_send_test_alert(self, admin):
        r = admin.post(f"{BASE_URL}/api/admin/alerts/test")
        assert r.status_code == 200, r.text
        res = {x["channel"]: x for x in r.json()["results"]}
        assert res["email"]["ok"] is True
        assert res["whatsapp"]["ok"] is False and "Twilio" in res["whatsapp"]["error"]

    def test_disabled_channels(self, admin):
        admin.put(f"{BASE_URL}/api/admin/settings", json={"alert_email_enabled": False, "alert_whatsapp_enabled": False})
        assert admin.post(f"{BASE_URL}/api/admin/alerts/test").status_code == 400


# ---------- editable content ----------
class TestContent:
    def test_content_roundtrip(self, admin):
        payload = {"about_title": "TEST_About", "about_image_1": "/images/food1.jpg", "rooms_title": "TEST_Rooms", "rooms_sub": "TEST_sub",
                   "tours_title": "TEST_Tours", "food_title": "TEST_Food", "step1_title": "TEST_S1", "location_title": "TEST_Loc",
                   "menu_title": "TEST_Menu", "menu_intro": "TEST_Intro", "auth_image": "/images/farm1.jpg", "footer_text": "TEST_Footer"}
        r = admin.put(f"{BASE_URL}/api/admin/settings", json=payload)
        assert r.status_code == 200
        pub = requests.get(f"{BASE_URL}/api/settings").json()
        for k, v in payload.items():
            assert pub[k] == v, k
