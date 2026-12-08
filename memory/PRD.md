# Letro Farmstay (letrosangti.com) — PRD

## Original problem statement
Domain:letrosangti.com
Features:-
1.Online Booking
2.Dates Availability, Room Availability Management with photos editable along with price.
3.Secure Payment to Personal Account for booking( Will add my bank details and UPI QR which can be changed or update in backend)
4.Tour Packages/trekking section which can be editable with pricing,images,dates.
5.Create Account/Admin Panel
6.Income Report/ Profit Report
7.Food Menu Selection with prices/Order using website which can be editable in backend ( can select suitable lunch/dinner time and this will be added in room bill together.
8. Invoice generation with proper homestay name, address, logo.

User choices: admin username/password (khandunamgye); guests self-register with self-built captcha; account required to book; payment = upload screenshot + reference, admin approves; Name "Letro Farmstay", address from Google Maps link; name/address/logo/SEO editable in backend; latest SEO practices.

## Architecture
- FastAPI (core.py, routes_public.py, routes_guest.py, routes_admin.py, seed.py) + MongoDB; Emergent object storage for images (public) and payment screenshots (private, owner/admin only).
- Custom auth: bcrypt + JWT bearer (7 days), login lockout per username+IP, PNG captcha (Pillow) on register.
- React 19 + Tailwind + shadcn; react-helmet-async for per-page SEO; JSON-LD (LodgingBusiness, HotelRoom, TouristTrip); /api/sitemap.xml; robots.txt.

## Personas
- Guest traveller (books rooms/treks, pays via UPI/bank, orders meals, downloads invoice)
- Host/admin Khandu Namgye (approves payments, manages rooms/dates/tours/menu, reports, settings)

## Implemented (2026-12-06)
- Public: home, rooms, room detail with live availability calendar, treks/tours with dates & seats, menu, location map
- Booking flow → payment page (bank details, UPI ID, QR, UPI deep link, screenshot+ref upload) → admin approve/reject → confirmed; 24h hold for unpaid bookings; re-check availability on payment
- Food ordering for active room bookings with meal type/date/time slots → added to room invoice
- Printable invoice with name, address, logo, GSTIN, room/tour + food lines, GST (snapshot at booking), paid/balance, PAID stamp
- Admin: bookings dashboard + stats, rooms CRUD (photos, price, units) + open/close dates, tours CRUD (dates, images), menu CRUD, food orders board, income/profit report with expenses + CSV export, guests list, settings (details, logo, bank/UPI/QR, meal times, SEO), password change
- Tested: iteration_1 (28/28 backend after fixes, frontend flows pass)

## Implemented (2026-12-06, iteration 2)
- Payment-proof alerts: email via Emergent-managed Resend (working), WhatsApp via Twilio REST (code ready; TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_WHATSAPP_FROM not yet added by owner, skipped gracefully). Admin Settings → Booking alerts: recipients, on/off, test button, alert log
- Weekend & festival pricing: per-room weekend price, admin-chosen weekend nights, seasons (date range + % on all rooms, highest % wins); quote endpoint, per-night prices on calendar, price_lines on booking and invoice
- Every homepage/page section editable (texts + photos) in Admin Settings → Homepage & page content; single photos can be replaced
- Tested: iteration_2 (46/46 backend, frontend flows pass; pricing-page race fixed after)

## Implemented (2026-12-08, iteration 3)
- MakeMyTrip-style Rates & Inventory (/admin/inventory): 14-day date strip (Sellable/Non Sel.), per room Open/Blocked switch, inventory stepper, per-date special rate with reset, calendar grid view, bulk update (rooms, date range, weekdays, open/close, inventory, rate). Stored in room_inventory {room_id,date,inventory,rate,blocked}; legacy rooms.blocked_dates migrated at startup. Special rate overrides weekend/festival rules.
- Room/tour gallery rewritten: all photos on mobile (swipe strip) and desktop (layout per photo count), "Show all N photos" lightbox with arrows/Esc
- Tested: iteration_3 (57/57 backend serial; frontend pass; crash on next-14-days fixed)

## Implemented (2026-12-08, iteration 4)
- Booking terms & house rules: editable in Admin Settings → Terms & rules; shown in "Before you book" dialog and /terms page; guests must tick agreement (backend enforces accept_terms, stores terms_accepted_at)
- Admin Invoices page: list/search, open inside admin, edit (invoice no/date, bill-to incl. address/GSTIN, extra lines, discount, GST %, paid override, note), reset, real PDF download (html2pdf.js) + print; guests also get Download PDF
- MakeMyTrip-style blocking: "Block dates" dialog (rooms, range, weekdays, block/unblock with confirm) and Quick block mode on calendar grid
- Tested: iteration_4 (70/70 backend, all frontend flows pass; minor UX items fixed after)

## Backlog
- P1: Email/WhatsApp notification to host on new payment proof and to guest on confirmation
- P1: Seasonal/weekend pricing for rooms
- P2: Gallery page, guest reviews, blog for SEO; server-side prerendering for richer crawler content
- P2: shadcn date pickers instead of native date inputs

## Next tasks
- Owner to fill real phone, email, bank, UPI ID, QR, logo, photos and prices in Admin → Settings / Rooms
