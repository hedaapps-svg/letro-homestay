import os
import io
import uuid
import hashlib
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv
from PIL import Image

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN = {"username": "khandunamgye", "password": "Letro@3458255a"}

mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

# ids of everything tests create, cleaned up at session end
CREATED = {"users": [], "bookings": [], "food_orders": [], "expenses": [], "rooms": [], "tours": [], "menu_items": [], "files": []}


def make_captcha(text="ABCDE"):
    cid = "TEST_" + str(uuid.uuid4())
    mdb.captchas.insert_one({"id": cid, "answer": hashlib.sha256(text.upper().encode()).hexdigest(),
                             "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()})
    return cid


def png_bytes():
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), (200, 30, 30)).save(buf, format="PNG")
    return buf.getvalue()


def register_guest(suffix=None):
    suffix = suffix or uuid.uuid4().hex[:8]
    body = {"name": "TEST Guest", "username": f"test_{suffix}", "email": f"test_{suffix}@example.com",
            "phone": "9999999999", "password": "test1234", "captcha_id": make_captcha("ABCDE"), "captcha_answer": "abcde"}
    r = requests.post(f"{BASE_URL}/api/auth/register", json=body)
    assert r.status_code == 200, r.text
    d = r.json()
    CREATED["users"].append(d["user"]["id"])
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {d['token']}"
    s.user = d["user"]
    return s


@pytest.fixture(scope="session")
def admin():
    r = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN)
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="session")
def guest_a():
    return register_guest()


@pytest.fixture(scope="session")
def guest_b():
    return register_guest()


@pytest.fixture(scope="session", autouse=True)
def cleanup():
    yield
    for coll, ids in CREATED.items():
        if ids:
            mdb[coll].delete_many({"id": {"$in": ids}})
    if CREATED["rooms"]:
        mdb.room_inventory.delete_many({"room_id": {"$in": CREATED["rooms"]}})
    uids = CREATED["users"]
    if uids:
        mdb.files.delete_many({"owner_id": {"$in": uids}})
        mdb.bookings.delete_many({"user_id": {"$in": uids}})
        mdb.food_orders.delete_many({"user_id": {"$in": uids}})
