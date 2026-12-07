# Be Glowing & Glam Beauty Studio

Full-stack jewelry e-commerce storefront (925 sterling silver and 18k gold-plated semi-jewelry) and makeup studio booking platform (by Beatriz Junqueira in Laguna, SC — Brazil), featuring native cross-selling, custom jewelry orders, WhatsApp checkout, and an owner management dashboard.

## Production Architecture

```text
+-----------------------+       HTTPS / REST       +------------------------+       psycopg3       +-----------------------+
|   Static Frontend     | -----------------------> |    FastAPI Backend     | -------------------> |   PostgreSQL (Neon)   |
|  frontend/ (Vercel)   | <----------------------- |   backend/ (Render)    | <------------------- |  (SQLite in local dev)|
+-----------------------+   JSON + WebP Data URLs  +------------------------+                      +-----------------------+
```

- **Frontend (`frontend/` — Vercel):** Static HTML5, Tailwind CSS (CDN), Lucide Icons (CDN), and modular Vanilla JavaScript (`js/api.js`, `js/app.js`, `js/admin.js`, `css/styles.css`). Automatically switches between `http://127.0.0.1:8000` on `localhost`/`127.0.0.1` and `PRODUCTION_API_URL` in production.
- **Backend (`backend/` — Render):** FastAPI + SQLAlchemy 2.0 + Pydantic v2 REST API exposing routes at both `/` and `/api`, handling slot availability, custom order formatting, JWT authentication, and server-side image/PDF optimization.
- **Database (`database/schema.sql` — Neon PostgreSQL / SQLite):** Uses SQLite (`sqlite:///./be_glowing_dev.db`) for zero-setup local development and Neon PostgreSQL in production (`postgres://` and `postgresql://` URLs are automatically normalized to `postgresql+psycopg://`).

## Key Features

### Public Storefront & Booking (`frontend/index.html`)
- **Jewelry Catalog:** Category filtering (`aneis`, `brincos`, `colares`, `pulseiras`, `aliancas`, `prata-925`, `banhado-18k`), real-time search, standardized `4:5` aspect-ratio product cards with hover image swap, `"Última peça"` stock badges, installment calculations, and a technical detail modal.
- **Persistent Shopping Bag:** Client-side cart saved in `localStorage` with quantity controls, a free-shipping progress bar (`R$ 150,00` threshold), and one-click WhatsApp order checkout.
- **Custom Jewelry & Rings:** Dedicated form for bespoke 925 sterling silver and 18k gold orders (`POST /custom-orders`) generating a formatted WhatsApp quote message.
- **Makeup Studio & Smart Booking (Glam Beauty Studio):** Showcases official services (*Make Express* and *Maquiagem Social*) with dynamic slot availability (`08:00` to `20:00` in 30-minute intervals across all days of the week, automatically blocking overlapping non-cancelled bookings).
- **Location & Travel Fee Handling:** Supports both in-studio appointments (displaying the Laguna, SC address and Google Maps link) and on-location home service (displaying the neighborhood travel-fee notice and reminding clients in the confirmation modal and WhatsApp summary).
- **Native Cross-Sell:** Allows clients to select `cross_sell_makeup` jewelry items during makeup booking to try on or purchase at their appointment.
- **Render Cold-Start UX:** Configured with a `60s` request timeout, automatic `GET` retries on `502`/`503`/`504` gateway wake-up responses, and a discreet top notice if the initial response takes longer than `2.5s`.

### Owner Admin Dashboard (`frontend/admin.html`)
- **JWT Authentication:** Protected login screen storing tokens under `be_glowing_token` in `localStorage`, with automatic redirect to login on `401`.
- **Real-Time KPIs & Stock Alerts:** Live counters for pending appointments, new custom orders, active jewelry items, and low-stock alerts (`<= 2` units).
- **Appointment & Custom Order Management:** Status updates plus single-item and batch deletion (`Select All`, `Delete Selected`, `Delete All`) guarded by a reusable two-step confirmation modal (acknowledgment checkbox + typing `APAGAR`).
- **Jewelry & Makeup Service CRUD:** Full creation, editing, quick inline price/stock updates, `is_featured` / `cross_sell_makeup` toggles, and deletion.
- **Storefront Hero Customization:** Dedicated **Capa da Loja** tab (`GET /settings` and `PATCH /admin/settings`) to preview and update the homepage Hero background image.
- **Persistent Media Uploads (`POST /admin/upload`):** Accepts images (`JPG`, `PNG`, `WEBP`, `GIF`, `HEIC`, `AVIF`) and `PDF` files (rendering page 1 via PyMuPDF), corrects EXIF orientation, composites transparency over a light canvas, resizes proportionally up to `1000px` width, and stores optimized WebP Base64 Data URLs (`data:image/webp;base64,...`) directly in the database so media survives ephemeral filesystem restarts.

## Security & Hardening

- **Password Hashing & Auth:** Passwords hashed with Argon2 (`pwdlib[argon2]`) and signed HS256 JWT tokens (`pyjwt`).
- **Login Rate Limiting:** `POST /auth/login` enforces a per-IP sliding window of **5 attempts per 60 seconds**, returning HTTP `429` when exceeded.
- **HTTP Security Headers:** Middleware adds `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin` to all responses.
- **Production Guardrails:** Interactive API documentation (`/docs`, `/redoc`, `/openapi.json`) is automatically disabled when `ENVIRONMENT="production"`, weak/default admin passwords are rejected in production seeding, and `FRONTEND_ORIGINS` is sanitized (stripping whitespace, quotes, and trailing slashes).
- **Healthcheck Endpoints:** Exposes `GET` and `HEAD` handlers on `/`, `/health`, `/ping`, and `/api/ping` for uptime monitors and Render health checks.

## Project Structure

```text
BeGlowing/
├── backend/
│   ├── app/
│   │   ├── core/          # Config, database session, Argon2/JWT security, idempotent seed
│   │   ├── routers/       # auth, products, makeup, custom_orders, admin & settings
│   │   ├── main.py        # FastAPI app, security headers, CORS, health routes
│   │   ├── models.py      # SQLAlchemy 2.0 ORM models
│   │   └── schemas.py     # Pydantic v2 request/response schemas
│   ├── .env.example       # Environment variables template
│   └── requirements.txt
├── database/
│   └── schema.sql         # Relational SQL schema mirror
├── frontend/
│   ├── css/styles.css     # Editorial typography and custom styles
│   ├── js/
│   │   ├── api.js         # Centralized fetch client with cold-start retry & timeout
│   │   ├── app.js         # Storefront, bag, custom orders & makeup booking logic
│   │   └── admin.js       # Owner dashboard, media uploaders & 2-step delete modal
│   ├── admin.html
│   └── index.html
└── README.md
```

## Running Locally

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` with your local credentials (`INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`), then start the API server:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

On startup, the API automatically creates the SQLite tables and seeds the initial jewelry catalog, makeup services (*Make Express* and *Maquiagem Social*), default Hero cover, and owner account.

### 2. Frontend Setup

Serve `frontend/` on port `5500` (matching the default `FRONTEND_ORIGINS` in `backend/.env.example`):

```powershell
cd frontend
python -m http.server 5500
```

Open:
- Storefront: `http://127.0.0.1:5500/index.html`
- Admin Dashboard: `http://127.0.0.1:5500/admin.html`

## Production Deployment

1. **Neon PostgreSQL:** Create a Neon database and copy the connection string for `DATABASE_URL`.
2. **Render (Backend):**
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Environment Variables: `APP_NAME`, `ENVIRONMENT=production`, `DATABASE_URL`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `FRONTEND_ORIGINS` (your Vercel URL), `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD`.
3. **Vercel (Frontend):**
   - Update `PRODUCTION_API_URL` in `frontend/js/api.js` with your Render service URL (without a trailing slash).
   - Deploy `frontend/` as the root directory on Vercel.
