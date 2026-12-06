import asyncio
import os
import re
import ipaddress
import logging
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx

from core import db, new_id, now_iso, get_settings

logger = logging.getLogger("letro.notify")

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ["EMERGENT_EMAIL_KEY"]
EMAIL_FROM_NAME = os.environ["EMAIL_FROM_NAME"]

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")


async def send_email(to: list[str], subject: str, html: str) -> str:
    _assert_safe_email(subject, html)
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": EMAIL_KEY},
                                 json={"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME})
    if resp.status_code >= 400:
        try:
            info = resp.json()
        except ValueError:
            info = {}
        raise RuntimeError(f"{resp.status_code} {info.get('code', '')} {info.get('message', resp.text[:200])}")
    return resp.json().get("id", "")


def twilio_configured() -> bool:
    return all(os.environ.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM"))


def _wa(num: str) -> str:
    num = num.strip().replace(" ", "")
    return num if num.startswith("whatsapp:") else f"whatsapp:{num}"


async def send_whatsapp(to: str, body: str) -> str:
    sid, token = os.environ["TWILIO_ACCOUNT_SID"], os.environ["TWILIO_AUTH_TOKEN"]
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", auth=(sid, token),
                                 data={"From": _wa(os.environ["TWILIO_WHATSAPP_FROM"]), "To": _wa(to), "Body": body})
    if resp.status_code >= 400:
        try:
            msg = resp.json().get("message", resp.text[:200])
        except ValueError:
            msg = resp.text[:200]
        raise RuntimeError(f"{resp.status_code} {msg}")
    return resp.json().get("sid", "")


def _split(value: str) -> list[str]:
    return [x.strip() for x in re.split(r"[,\s;]+", value or "") if x.strip()]


async def _log(kind: str, channel: str, ok: bool, detail: str, booking_no: str = ""):
    await db.alert_logs.insert_one({"id": new_id(), "kind": kind, "channel": channel, "ok": ok, "detail": detail[:300],
                                    "booking_no": booking_no, "created_at": now_iso()})


def _dates(b: dict) -> str:
    return f"{b['check_in']} to {b['check_out']}" if b["type"] == "room" else b.get("tour_date", "")


async def alert_payment_submitted(b: dict, test: bool = False) -> list[dict]:
    s = await get_settings()
    results = []
    amount = b.get("pay_amount", b.get("amount", 0))
    ref = (b.get("payment") or {}).get("reference", "")
    admin_url = f"{s['site_url'].rstrip('/')}/admin"
    kind = "test" if test else "payment_submitted"
    emails = _split(s.get("alert_emails", ""))
    if s.get("alert_email_enabled", True) and emails:
        subject = f"{'[Test] ' if test else ''}Payment proof received - {b['booking_no']}"
        html = (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#1c1d1a">'
            f'<h2 style="margin:0 0 12px;color:#1b4d3e">New payment to verify</h2>'
            f'<p style="margin:0 0 16px">{escape(b["guest_name"])} uploaded a payment screenshot.</p>'
            '<table role="presentation" cellpadding="6" style="border-collapse:collapse;font-size:14px">'
            f'<tr><td style="color:#5a6058">Booking</td><td><strong>{escape(b["booking_no"])}</strong></td></tr>'
            f'<tr><td style="color:#5a6058">For</td><td>{escape(b.get("item_name", ""))}</td></tr>'
            f'<tr><td style="color:#5a6058">Dates</td><td>{escape(_dates(b))}</td></tr>'
            f'<tr><td style="color:#5a6058">Amount</td><td>Rs. {amount:,.2f}</td></tr>'
            f'<tr><td style="color:#5a6058">Reference</td><td>{escape(ref)}</td></tr>'
            f'<tr><td style="color:#5a6058">Guest phone</td><td>{escape(b.get("guest_phone", ""))}</td></tr>'
            '</table>'
            f'<p style="margin:20px 0"><a href="{escape(admin_url)}" style="background:#1b4d3e;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none">Open admin panel</a></p>'
            f'<p style="font-size:12px;color:#888">Sent by {escape(EMAIL_FROM_NAME)} booking system.</p>'
            '</td></tr></table>'
        )
        try:
            await send_email(emails, subject, html)
            await _log(kind, "email", True, ", ".join(emails), b["booking_no"])
            results.append({"channel": "email", "ok": True})
        except Exception as e:
            logger.warning("Alert email failed: %s", e)
            await _log(kind, "email", False, str(e), b["booking_no"])
            results.append({"channel": "email", "ok": False, "error": str(e)})
    number = (s.get("alert_whatsapp") or "").strip()
    if s.get("alert_whatsapp_enabled", True) and number:
        if not twilio_configured():
            await _log(kind, "whatsapp", False, "Twilio keys not added yet", b["booking_no"])
            results.append({"channel": "whatsapp", "ok": False, "error": "Twilio keys not added yet"})
        else:
            body = (f"{'[Test] ' if test else ''}{s['name']}: payment proof received\n"
                    f"Booking {b['booking_no']} - {b['guest_name']} ({b.get('guest_phone', '')})\n"
                    f"{b.get('item_name', '')}, {_dates(b)}\nAmount Rs. {amount:,.2f}, Ref {ref}\nVerify: {admin_url}")
            try:
                await send_whatsapp(number, body)
                await _log(kind, "whatsapp", True, number, b["booking_no"])
                results.append({"channel": "whatsapp", "ok": True})
            except Exception as e:
                logger.warning("Alert WhatsApp failed: %s", e)
                await _log(kind, "whatsapp", False, str(e), b["booking_no"])
                results.append({"channel": "whatsapp", "ok": False, "error": str(e)})
    return results


_tasks: set = set()


def fire_payment_alert(b: dict) -> None:
    async def run():
        try:
            await alert_payment_submitted(b)
        except Exception as e:
            logger.error("Payment alert crashed: %s", e)
    task = asyncio.create_task(run())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
