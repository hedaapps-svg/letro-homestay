# Rates & inventory (room_inventory overrides) + gallery upload tests (iteration 3)
from datetime import date, timedelta

import pytest
import requests

from conftest import BASE_URL, CREATED, mdb, png_bytes

D0 = date.today() + timedelta(days=50)


def ds(n):
    return (D0 + timedelta(days=n)).isoformat()


@pytest.fixture(scope="module")
def room(admin):
    body = {"name": "TEST_Inventory Room", "price_per_night": 2000, "weekend_price": 0, "capacity": 2, "units": 1, "active": True, "images": []}
    r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json=body)
    assert r.status_code == 200, r.text
    d = r.json()
    CREATED["rooms"].append(d["id"])
    yield d
    mdb.room_inventory.delete_many({"room_id": d["id"]})


def inv(admin, **kw):
    return admin.put(f"{BASE_URL}/api/admin/inventory", json=kw)


# ---- admin API ----
class TestInventoryAPI:
    def test_get_inventory_shape(self, admin, room):
        r = admin.get(f"{BASE_URL}/api/admin/inventory", params={"start": ds(0), "days": 14})
        assert r.status_code == 200
        data = r.json()
        assert len(data["dates"]) == 14 and data["dates"][0] == ds(0)
        rr = next(x for x in data["rooms"] if x["id"] == room["id"])
        c = rr["days"][ds(0)]
        assert c == {"total": 1, "booked": 0, "left": 1, "blocked": False, "rate": None, "price": 2000}

    def test_guest_forbidden(self, guest_a):
        assert guest_a.get(f"{BASE_URL}/api/admin/inventory", params={"start": ds(0)}).status_code == 403
        assert guest_a.put(f"{BASE_URL}/api/admin/inventory", json={"room_ids": ["x"], "start": ds(0), "end": ds(0), "blocked": True}).status_code == 403

    def test_invalid_range_and_nothing(self, admin, room):
        assert inv(admin, room_ids=[room["id"]], start=ds(3), end=ds(1), blocked=True).status_code == 400
        assert inv(admin, room_ids=[room["id"]], start=ds(0), end=ds(400), blocked=True).status_code == 400
        r = inv(admin, room_ids=[room["id"]], start=ds(0), end=ds(1))
        assert r.status_code == 400 and "Nothing" in r.json()["detail"]
        assert inv(admin, room_ids=["nope"], start=ds(0), end=ds(0), blocked=True).status_code == 404

    def test_block_makes_unavailable_and_409(self, admin, room, guest_a):
        r = inv(admin, room_ids=[room["id"]], start=ds(1), end=ds(1), blocked=True)
        assert r.status_code == 200 and r.json()["updated"] == 1
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(0), "days": 5}).json()
        assert a["dates"][ds(1)] == "blocked" and a["dates"][ds(0)] == "available"
        b = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(0), "check_out": ds(2), "guests": 1})
        assert b.status_code == 409
        inv(admin, room_ids=[room["id"]], start=ds(1), end=ds(1), blocked=False)
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(0), "days": 5}).json()
        assert a["dates"][ds(1)] == "available"

    def test_inventory_zero_unavailable(self, admin, room, guest_a):
        assert inv(admin, room_ids=[room["id"]], start=ds(3), end=ds(3), inventory=0).status_code == 200
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(3), "days": 1}).json()
        assert a["dates"][ds(3)] == "blocked"
        b = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(3), "check_out": ds(4), "guests": 1})
        assert b.status_code == 409

    def test_inventory_above_units_allows_more(self, admin, room, guest_a, guest_b):
        assert inv(admin, room_ids=[room["id"]], start=ds(5), end=ds(5), inventory=2).status_code == 200
        body = {"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(5), "check_out": ds(6), "guests": 1}
        b1 = guest_a.post(f"{BASE_URL}/api/bookings", json=body)
        assert b1.status_code == 200, b1.text
        CREATED["bookings"].append(b1.json()["id"])
        b2 = guest_b.post(f"{BASE_URL}/api/bookings", json=body)
        assert b2.status_code == 200, b2.text
        CREATED["bookings"].append(b2.json()["id"])
        b3 = guest_a.post(f"{BASE_URL}/api/bookings", json=body)
        assert b3.status_code == 409
        c = admin.get(f"{BASE_URL}/api/admin/inventory", params={"start": ds(5), "days": 1}).json()
        cc = next(x for x in c["rooms"] if x["id"] == room["id"])["days"][ds(5)]
        assert cc["booked"] == 2 and cc["left"] == 0 and cc["total"] == 2

    def test_special_rate_overrides(self, admin, room, guest_a):
        assert inv(admin, room_ids=[room["id"]], start=ds(7), end=ds(7), rate=3333).status_code == 200
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(7), "days": 2}).json()
        assert a["prices"][ds(7)] == 3333 and a["prices"][ds(8)] == 2000
        q = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/quote", params={"check_in": ds(7), "check_out": ds(9)}).json()
        assert q["total"] == 5333
        b = guest_a.post(f"{BASE_URL}/api/bookings", json={"type": "room", "accept_terms": True, "room_id": room["id"], "check_in": ds(7), "check_out": ds(9), "guests": 1})
        assert b.status_code == 200, b.text
        bid = b.json()["id"]
        CREATED["bookings"].append(bid)
        assert b.json()["amount"] == 5333
        assert any(l["rate"] == 3333 for l in b.json()["price_lines"])
        inv_r = guest_a.get(f"{BASE_URL}/api/bookings/{bid}/invoice").json()
        assert inv_r["booking"]["amount"] == 5333
        # reset
        assert inv(admin, room_ids=[room["id"]], start=ds(7), end=ds(7), reset_rate=True).status_code == 200
        q = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/quote", params={"check_in": ds(10), "check_out": ds(11)}).json()
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(7), "days": 1}).json()
        assert a["prices"][ds(7)] == 2000 and q["total"] == 2000

    def test_weekday_filter(self, admin, room):
        r = inv(admin, room_ids=[room["id"]], start=ds(14), end=ds(27), weekdays=[5, 6], rate=2500)
        assert r.status_code == 200 and r.json()["updated"] == 4
        c = admin.get(f"{BASE_URL}/api/admin/inventory", params={"start": ds(14), "days": 14}).json()
        days = next(x for x in c["rooms"] if x["id"] == room["id"])["days"]
        for d, v in days.items():
            assert (v["rate"] == 2500) == (date.fromisoformat(d).weekday() in (5, 6))

    def test_legacy_block_dialog(self, admin, room):
        r = admin.post(f"{BASE_URL}/api/admin/rooms/{room['id']}/block", json={"dates": [ds(30)], "blocked": True})
        assert r.status_code == 200
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(30), "days": 1}).json()
        assert a["dates"][ds(30)] == "blocked"
        admin.post(f"{BASE_URL}/api/admin/rooms/{room['id']}/block", json={"dates": [ds(30)], "blocked": False})
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(30), "days": 1}).json()
        assert a["dates"][ds(30)] == "available"

    def test_legacy_blocked_dates_kept_when_editing_inventory(self, admin, room):
        # rooms with old-style blocked_dates (pre-migration) must stay blocked when only inventory/rate is changed
        mdb.rooms.update_one({"id": room["id"]}, {"$set": {"blocked_dates": [ds(32)]}})
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(32), "days": 1}).json()
        assert a["dates"][ds(32)] == "blocked"
        inv(admin, room_ids=[room["id"]], start=ds(32), end=ds(32), rate=2100)
        a = requests.get(f"{BASE_URL}/api/rooms/{room['id']}/availability", params={"start": ds(32), "days": 1}).json()
        mdb.rooms.update_one({"id": room["id"]}, {"$set": {"blocked_dates": []}})
        assert a["dates"][ds(32)] == "blocked", "legacy blocked date silently re-opened by a rate-only edit"


# ---- gallery: multiple uploads persisted and served ----
class TestGallery:
    def test_multi_image_room(self, admin):
        paths = []
        for i in range(4):
            r = admin.post(f"{BASE_URL}/api/admin/upload", files={"file": (f"TEST_{i}.png", png_bytes(), "image/png")})
            assert r.status_code == 200, r.text
            paths.append(r.json()["path"])
        r = admin.post(f"{BASE_URL}/api/admin/catalog/rooms", json={"name": "TEST_Gallery Api Room", "price_per_night": 1000, "images": paths})
        rid = r.json()["id"]
        CREATED["rooms"].append(rid)
        pub = requests.get(f"{BASE_URL}/api/rooms/{r.json()['slug']}").json()
        assert pub["images"] == paths
        for p in paths:
            f = requests.get(f"{BASE_URL}/api/files/{p}")
            assert f.status_code == 200 and f.headers["content-type"].startswith("image/")
        mdb.files.delete_many({"storage_path": {"$in": paths}})
