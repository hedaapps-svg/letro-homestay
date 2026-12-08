import os
from datetime import date, timedelta

from core import db, new_id, now_iso, hash_password, logger


async def seed_admin():
    username = os.environ["ADMIN_USERNAME"].strip().lower()
    if await db.users.find_one({"username": username}):
        return
    await db.users.insert_one({"id": new_id(), "username": username, "name": "Khandu Namgye", "email": f"{username}@letrosangti.com",
                               "phone": "", "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]), "role": "admin", "created_at": now_iso()})
    logger.info("Admin account created")


ROOMS = [
    ("Riverside Pine Room", "Wood-panelled double room facing the Sangti river, with a private balcony and warm quilts for cold valley nights. [Sample text - edit in Admin]", 3500, 2, 2, "Queen bed", ["Private bathroom", "Hot water", "River view", "Balcony", "Wi-Fi"], ["/images/room1.jpg", "/images/room3.jpg"]),
    ("Orchard Family Room", "Spacious room above the apple orchard with one double and one single bed, ideal for families. [Sample text - edit in Admin]", 4200, 4, 1, "Double + single", ["Private bathroom", "Hot water", "Orchard view", "Heater"], ["/images/room2.jpg", "/images/room1.jpg"]),
    ("Traditional Attic Room", "Cosy attic under the sloping wooden roof, built in the local Monpa style. [Sample text - edit in Admin]", 2800, 2, 1, "Double bed", ["Shared bathroom", "Hot water", "Valley view"], ["/images/room4.jpg", "/images/room3.jpg"]),
]

TOURS = [
    ("Sangti Valley Day Trek", "A gentle guided walk along the Sangti river, through pine forest and village farms. [Sample text - edit in Admin]", "Morning: start from the farmstay\nMidday: riverside packed lunch\nAfternoon: village walk and return", 1800, "1 day", "Easy", "Trek", ["Local guide", "Packed lunch", "Tea break"], ["/images/trek1.jpg", "/images/trek3.jpg"]),
    ("Dirang Heritage Tour", "Visit the old Dirang Dzong village, hot springs and monastery with a local guide. [Sample text - edit in Admin]", "Dirang Dzong village\nHot water springs\nMonastery visit", 1200, "Half day", "Easy", "Tour", ["Local guide", "Transport"], ["/images/farm1.jpg", "/images/farm2.jpg"]),
    ("High Ridge Camping Trek", "Two-day trek to the ridge above the valley with an overnight camp. [Sample text - edit in Admin]", "Day 1: climb through forest, camp at ridge\nDay 2: sunrise view and descend", 4500, "2 days / 1 night", "Moderate", "Trek", ["Guide", "Tents", "All meals on trek"], ["/images/trek2.jpg", "/images/trek1.jpg"]),
]

MENU = [
    ("Farm Breakfast", "Eggs, toast, seasonal fruit and tea or coffee", 180, "Breakfast", False, "/images/food3.jpg"),
    ("Puri Sabzi", "Fresh puris with potato curry", 150, "Breakfast", True, ""),
    ("Veg Thukpa", "Hand-pulled noodle soup with farm vegetables", 180, "Lunch", True, "/images/food1.jpg"),
    ("Veg Momos (8 pcs)", "Steamed dumplings with chilli chutney", 160, "Lunch", True, "/images/food2.jpg"),
    ("Chicken Momos (8 pcs)", "Steamed chicken dumplings with chilli chutney", 220, "Lunch", False, "/images/food2.jpg"),
    ("Red Rice Veg Thali", "Local red rice, dal, seasonal sabzi, salad and pickle", 280, "Dinner", True, ""),
    ("Chicken Thali", "Rice, dal, chicken curry, sabzi and salad", 380, "Dinner", False, ""),
    ("Butter Tea", "Traditional salted butter tea", 60, "Beverages", True, ""),
]


def upcoming_saturdays(n: int) -> list[str]:
    d = date.today() + timedelta(days=1)
    while d.weekday() != 5:
        d += timedelta(days=1)
    return [(d + timedelta(weeks=i)).isoformat() for i in range(n)]


async def migrate_blocked_dates():
    async for r in db.rooms.find({"blocked_dates.0": {"$exists": True}}, {"_id": 0, "id": 1, "blocked_dates": 1}):
        for d in r["blocked_dates"]:
            doc = await db.room_inventory.find_one({"room_id": r["id"], "date": d}, {"_id": 0})
            if not doc or "blocked" not in doc:
                await db.room_inventory.update_one({"room_id": r["id"], "date": d}, {"$set": {"blocked": True}}, upsert=True)
        await db.rooms.update_one({"id": r["id"]}, {"$set": {"blocked_dates": []}})


async def seed_catalog():
    if not await db.rooms.count_documents({}):
        for i, (name, desc, price, cap, units, bed, amen, imgs) in enumerate(ROOMS):
            await db.rooms.insert_one({"id": new_id(), "name": name, "slug": name.lower().replace(" ", "-"), "description": desc, "price_per_night": price,
                                       "capacity": cap, "units": units, "bed_type": bed, "size": "", "amenities": amen, "images": imgs,
                                       "active": True, "deleted": False, "sort_order": i, "blocked_dates": [], "created_at": now_iso()})
    if not await db.tours.count_documents({}):
        for i, (name, desc, itin, price, dur, diff, cat, inc, imgs) in enumerate(TOURS):
            await db.tours.insert_one({"id": new_id(), "name": name, "slug": name.lower().replace(" ", "-"), "description": desc, "itinerary": itin,
                                       "price_per_person": price, "duration": dur, "difficulty": diff, "category": cat, "max_group": 10,
                                       "dates": upcoming_saturdays(6), "inclusions": inc, "images": imgs, "active": True, "deleted": False,
                                       "sort_order": i, "created_at": now_iso()})
    if not await db.menu_items.count_documents({}):
        for i, (name, desc, price, cat, veg, img) in enumerate(MENU):
            await db.menu_items.insert_one({"id": new_id(), "name": name, "description": desc, "price": price, "category": cat, "veg": veg,
                                            "image": img, "available": True, "deleted": False, "sort_order": i, "created_at": now_iso()})
