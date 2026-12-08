import asyncio
import logging
import os
from contextlib import suppress

from fastapi import FastAPI
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from core import db, client, init_storage
from routes_public import router as public_router
from routes_guest import router as guest_router
from routes_admin import router as admin_router
from seed import seed_admin, seed_catalog, migrate_blocked_dates

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("username", ASCENDING)], name="username", unique=True),
              IndexModel([("email", ASCENDING)], name="email")],
    "rooms": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("slug", ASCENDING)], name="slug")],
    "room_inventory": [IndexModel([("room_id", ASCENDING), ("date", ASCENDING)], name="room_date", unique=True)],
    "tours": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("slug", ASCENDING)], name="slug")],
    "menu_items": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "bookings": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("user_id", ASCENDING)], name="user_id"),
                 IndexModel([("room_id", ASCENDING), ("check_in", ASCENDING)], name="room_dates"),
                 IndexModel([("tour_id", ASCENDING), ("tour_date", ASCENDING)], name="tour_date"),
                 IndexModel([("status", ASCENDING)], name="status"), IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "food_orders": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("booking_id", ASCENDING)], name="booking_id"),
                    IndexModel([("user_id", ASCENDING)], name="user_id"), IndexModel([("meal_date", ASCENDING)], name="meal_date")],
    "expenses": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("date", ASCENDING)], name="date")],
    "files": [IndexModel([("storage_path", ASCENDING)], name="storage_path")],
    "captchas": [IndexModel([("id", ASCENDING)], name="id")],
    "login_attempts": [IndexModel([("username", ASCENDING)], name="username")],
    "settings": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI(title="Letro Farmstay API")
app.include_router(public_router)
app.include_router(guest_router)
app.include_router(admin_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await seed_admin()
    await seed_catalog()
    await migrate_blocked_dates()
    try:
        init_storage()
        logger.info("Storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
