# Trade Book

> **Trade Smart. Track Everything. Improve Every Day.**

A modern, multi-tenant **Trading Journal, Analytics, Psychology & AI Coaching Platform** — built with React, TypeScript, Express, Firebase, and Google Gemini AI.

**Live App:** [tradebook-gray-seven.vercel.app](https://tradebook-gray-seven.vercel.app)  
**Built by:** [Saif Salmani](https://saifsalmani.me) · [saifsalmani224@gmail.com](mailto:saifsalmani224@gmail.com)

---

## Highlights

- **Multi-Tenant Private Workspaces:** Public sign-up with **Mobile + Password** or **Google Sign-In**. Every user gets an isolated workspace — no user can ever access another user's trades, journals, balances, or settings.
- **Role-Based Access Control (RBAC):** Workspace admins can invite sub-users (`admin`, `trader`, `viewer`) under their own workspace.
- **Owner Master Control Center (`/master`):** Dedicated platform-owner console with signup analytics, user/sub-user management, password resets, forced session revocation, live feature switches (public signup, Google login, Gemini AI, live market feed, maintenance mode, announcement banners), in-app broadcasts, CSV directory export, and audit logging — **all without exposing any user's private trading data**.
- **Gemini AI Trading Analyst + Live Market Quotes:** Combines deterministic Trade Book calculations with **Google Gemini AI** and **free live public market quotes** (indices, equities, crypto) to answer performance questions, spot mistakes, and summarize sessions.
- **App-Like Mobile & Desktop Experience:** Full dark-mode fintech terminal on desktop plus a native-feeling bottom navigation bar, slide-up menus, card-based trade ledger, and installable PWA-ready viewport on iOS & Android.

---

## Core Modules

| Module | What It Does |
| --- | --- |
| **Dashboard** | 12 financial KPI cards, 8 performance indicators, 7 interactive Recharts visualizations, and flexible date filters |
| **Trade Journal & Quick Entry** | 30-second trade entry, live P/L preview, BUY/SELL, Options & Futures lot sizes, partial exits, configurable brokerage & statutory charges (STT, exchange, SEBI, GST, stamp duty), screenshots via Firebase Storage, search/filters/pagination, CSV export |
| **Daily Trading Notebook** | Pre-market plan, daily risk limit, session trade ledger, watchlist rows, closing summary, and end-of-day observations |
| **Trading Calendar** | Color-coded monthly grid (green profit / red loss / grey no trades) with session breakdown modal and monthly summary |
| **Performance Analytics** | Profit Factor, Expectancy, Recovery Factor, Max Drawdown, streaks, weekday/entry-hour/instrument/strategy/condition breakdowns, and automated behavioral pattern detection |
| **Trading Psychology** | Pre-market check-in, post-market discipline checklist, fear/greed balance, impulsive/revenge trade counts, and emotion vs P/L chart |
| **Mistake Tracker** | Mistake frequency chart, exact financial impact across standalone logs & trade tags, month-over-month delta, and improvement score |
| **Watchlist & Trade Planner** | Planned entry, target, and stop loss with automatic R:R ratio and one-click conversion into a live trade |
| **Automated Reports** | Daily, Weekly, Monthly, and Yearly reports with deterministic feedback, AI coaching notes, and **PDF / CSV exports** |
| **Trading Insights (Gemini AI)** | Ask natural-language questions about your performance or live market quotes — zero fabricated numbers, zero trade signals |
| **Settings & Backup** | Capital, currency, timezone, risk limits, brokerage schedule, notification preferences, security settings, JSON backup export, and workspace user management |

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons, Recharts, jsPDF, React Router
- **Backend:** Node.js, Express.js, TypeScript, Zod, Helmet, CORS, Express Rate Limit, bcryptjs
- **Database, Auth & Storage:** Firebase Authentication (custom tokens + Google OAuth), Cloud Firestore, Firebase Storage, Firebase Admin SDK
- **AI & Market Data:** Google Gemini REST API (optional, free-tier compatible) + Yahoo Finance public quote feed
- **Deployment:** Vercel (frontend) · Render (backend) · Firebase (Auth, Firestore, Storage)

---

## Project Structure

```text
tradebook/
├── shared/               # Shared types, Zod schemas, deterministic P/L calculator & analytics engine
├── backend/              # Express REST API, Firebase Admin SDK, auth, Gemini AI, market quotes, audit logs
├── frontend/             # Dark-mode React SPA (desktop terminal + native-style mobile app UI)
├── firestore.rules       # Strict tenant-isolated Cloud Firestore Security Rules
├── firestore.indexes.json
├── storage.rules         # Per-user attachment & avatar rules
├── render.yaml           # Free-tier Render Blueprint for the Express API
├── vercel.json           # Root Vercel build & SPA rewrite configuration
└── firebase.json         # Firebase project & emulator configuration
```

---

## Security Architecture

- **Custom Mobile + Password Auth:** Passwords are hashed with `bcryptjs` (cost 12) and stored in a locked server-only `authCredentials` collection (`allow read, write: if false`). Authenticated sessions use **Firebase Custom Tokens** verified with revocation checks.
- **Google Sign-In:** Verifies Firebase ID tokens server-side and provisions isolated workspaces automatically on first login.
- **Strict Data Isolation:** All trading queries and writes are scoped by `workspaceId`, preventing cross-tenant access.
- **Owner Privacy Guarantee:** Even the platform `owner` role can manage accounts, security settings, and global toggles without seeing any user's private trading records.
- **Server-Side Validation & Rate Limiting:** All API payloads are validated with Zod; login, signup, password reset, and API routes are rate-limited.
- **Privacy-Safe AI:** Only anonymized aggregate stats are sent to Gemini AI — never phone numbers, emails, names, UIDs, or raw personal notes.

---

## Local Setup

### Prerequisites
- Node.js `>= 20`
- A Firebase project with **Authentication**, **Cloud Firestore**, and **Firebase Storage** enabled
- *(Optional)* A free Gemini API key from [Google AI Studio](https://aistudio.google.com)

### 1. Install Dependencies
```bash
git clone https://github.com/Saif09inAction/tradebook.git
cd tradebook
npm install
```

### 2. Configure Environment Variables
- **Backend (`backend/.env`):** Copy from `backend/.env.example` and configure:
  - `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`
  - `FIREBASE_SERVICE_ACCOUNT_PATH=./service-account.json` *(or `FIREBASE_SERVICE_ACCOUNT_JSON`)*
  - `BOOTSTRAP_ADMIN_PHONE`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` *(used once by `npm run seed`)*
  - *(Optional)* `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-flash-lite-latest`
- **Frontend (`frontend/.env`):** Copy from `frontend/.env.example` and add your public `VITE_FIREBASE_*` web config keys.

### 3. Deploy Rules & Seed Owner Account
```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage
npm run seed
```

### 4. Run Locally
```bash
npm run dev
```
- **Web:** `http://localhost:5173`
- **API:** `http://localhost:4000`

### 5. Build & Test
```bash
npm run build
npm test
```

---

## Deployment

### Backend (Render)
1. Create a new **Blueprint** on [Render](https://dashboard.render.com) connected to this repo (`render.yaml` is pre-configured).
2. Add your secret env vars: `FIREBASE_SERVICE_ACCOUNT_JSON` (minified single-line JSON) and optional `GEMINI_API_KEY`.
3. Set `FRONTEND_ORIGIN` to your live frontend URL.

### Frontend (Vercel)
1. Import the repo into [Vercel](https://vercel.com) with **Framework Preset = `Vite`** and **Root Directory = `.`** (`vercel.json` handles workspace build & SPA routing).
2. Add `VITE_API_BASE_URL` (your Render URL) and all `VITE_FIREBASE_*` variables as **`Config`** type.
3. Add your live Vercel domain to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## Disclaimer

Trade Book is a **trading journal, analytics, and educational self-review tool**. It does **not** provide financial advice, portfolio management, or buy/sell trade signals. Free public market quotes may be briefly delayed.

---

## Author

**Saif Salmani** — Full-Stack Developer  
- Website: [saifsalmani.me](https://saifsalmani.me)
- Email: [saifsalmani224@gmail.com](mailto:saifsalmani224@gmail.com)
- GitHub: [@Saif09inAction](https://github.com/Saif09inAction)
