# Srivari Travels – Car Rental Booking Platform

A full-stack car rental website with customer booking portal and admin management panel.

## Tech Stack

- **Backend**: Node.js + Express
- **Database**: sql.js (pure-JavaScript SQLite – no native binaries needed)
- **Frontend**: Vanilla HTML/CSS/JS (no framework dependencies)
- **Excel Export**: xlsx library
- **Auth**: express-session + bcryptjs

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```
PORT=3000
SESSION_SECRET=change-this-to-something-random
ADMIN_PASSWORD=admin123
WHATSAPP_NUMBER=919876543210   # Your WhatsApp (country code, no +)
WEBSITE_URL=http://localhost:3000
```

### 3. Run the server

```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 4. Open in browser

| URL | Description |
|-----|-------------|
| `http://localhost:3000` | Customer booking site |
| `http://localhost:3000/admin` | Admin panel |

**Default admin credentials:** `admin` / `admin123`  
*(Change via Settings → Change Password after first login)*

---

## Features

### Customer Site

- Hero section with professional design
- Fleet showcase with **filters** (type, transmission, seats, price)
- **Real-time price calculator** as options are selected
- Booking form with:
  - Car selection with live preview
  - Date picker with auto day-count
  - Add-ons: Driver (+₹500/day), GPS (+₹100/day), Child Seat (+₹150/day), Insurance (+₹200/day)
  - Discount code field
  - Special requirements
- **Floating WhatsApp button** for instant customer contact
- Post-booking WhatsApp notification link for admin
- Fully responsive (mobile-first)

### Admin Panel (`/admin`)

- **Dashboard** – bookings count, revenue stats, chart, recent activity
- **Bookings Table** – filter by status/car/date, search, bulk export to Excel
- **Calendar View** – colour-coded monthly calendar of all bookings
- **Fleet Management** – add/edit/delete cars, toggle availability
- **Discount Codes** – create percentage or fixed codes, set expiry & usage limits
- **Settings** – update business info, WhatsApp number, toggle notifications
- **Password Change** – secure in-app password update

---

## Sample Cars (pre-loaded)

| Car | Type | Seats | Transmission | Price/Day |
|-----|------|-------|-------------|-----------|
| Toyota Camry | Sedan | 5 | Automatic | ₹2,500 |
| Honda City | Sedan | 5 | Manual | ₹2,000 |
| Mahindra Scorpio | SUV | 7 | Manual | ₹3,500 |
| Toyota Fortuner | SUV | 7 | Automatic | ₹5,500 |
| Mercedes E-Class | Luxury | 5 | Automatic | ₹8,000 |
| BMW 5 Series | Luxury | 5 | Automatic | ₹9,000 |

Sample discount code: **WELCOME10** (10% off)

---

## Deployment

### Replit / Railway / Render

1. Push this repo to GitHub
2. Connect to Replit / Railway / Render
3. Set environment variables from `.env.example`
4. Start command: `npm start`
5. The `srivari.db` file is created automatically on first boot

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `SESSION_SECRET` | Secret for session signing | *(required)* |
| `ADMIN_PASSWORD` | Initial admin password | `admin123` |
| `WHATSAPP_NUMBER` | Admin WhatsApp (digits only) | `919876543210` |
| `WEBSITE_URL` | Public URL (for WA notifications) | `http://localhost:3000` |

---

## Database

SQLite file: `srivari.db` (auto-created)

Tables: `cars`, `bookings`, `discounts`, `admin_users`, `settings`

No migration needed – schema is auto-created on first boot.
