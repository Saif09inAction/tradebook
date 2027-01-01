# Zahid TradeBook

> **Trade Smart. Track Everything. Improve Every Day.**

A production-ready, security-hardened, modern dark-theme trading journal, analytics, psychology, mistake-tracking, and automated reporting platform built for **Zahid** — architected from day one for future multi-user expansion.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Radix / Shadcn-style UI, Lucide Icons, Recharts, jsPDF, React Router |
| **Backend** | Node.js, Express.js, TypeScript, Zod validation, Helmet, CORS, Express Rate Limit, bcryptjs |
| **Database & Auth** | Firebase Authentication (custom tokens), Cloud Firestore, Firebase Storage, Firebase Admin SDK |
| **Shared Engine** | `@tradebook/shared` — deterministic P/L calculator, brokerage estimator, analytics engine, behavioral pattern detector, report generator, and Q&A insights analyst |

---

## Architecture Overview

```
zahid tradebook/
├── shared/          # Shared TypeScript types, Zod schemas, P/L calculator, analytics, insights
├── backend/         # Express REST API + Firebase Admin SDK + custom phone+password auth
├── frontend/        # Dark-mode React fintech terminal (collapsible sidebar, Recharts, jsPDF)
├── firestore.rules  # Strict per-user isolation + custom-claim RBAC + server-only credential lock
├── firestore.indexes.json
├── storage.rules    # Per-user attachment & screenshot rules (<= 10 MB images/PDF)
└── firebase.json    # Hosting, Firestore, Storage, and Emulator Suite config
```

---

## Security Architecture (Phone + Password with Firebase Custom Tokens)

Firebase's native phone provider uses OTP SMS. To deliver **mobile number + password** securely:

1. **Separated Credentials:** `authCredentials/{uid}` stores only `bcryptjs` (cost 12) password hashes and is completely locked (`allow read, write: if false;`) from all client SDKs.
2. **Backend Login Flow (`POST /api/auth/login`):**
   - Rate-limited per IP + phone number (8 attempts / 15 min).
   - Verifies bcrypt password hash server-side.
   - Checks account status (`active` vs `disabled`).
   - Mints a Firebase Custom Token carrying the user's `role` custom claim (`owner`, `admin`, `trader`, `viewer`).
3. **Frontend Session:** Signs in via `signInWithCustomToken(auth, token)` with `browserLocalPersistence` ("Remember session") or `browserSessionPersistence`.
4. **Protected API Routes:** Every private API route verifies the Firebase ID token **with revocation checking** (`verifyIdToken(token, true)`) and strictly scopes every Firestore query/write by `userId`.
5. **Password Reset & Change:** Generates SHA-256 hashed 6-digit codes with 15-min expiry and attempt caps; password changes revoke all active refresh tokens immediately.
6. **Zero Secrets in Frontend:** Firebase Admin service account private keys live **only** in backend environment variables (never in `frontend/`).

---

## Firebase Setup Instructions (`zahid-tradebook`)

### 1. Enable Firebase Services in the Console
Open your project **zahid-tradebook** in the [Firebase Console](https://console.firebase.google.com/project/zahid-tradebook):
1. **Authentication:** Enable **Sign-in method** → enable any baseline provider if needed; Custom Tokens work automatically with Firebase Admin SDK.
2. **Cloud Firestore:** Create a Firestore database (recommended region: `asia-south1` for India).
3. **Firebase Storage:** Click **Get Started** to activate your bucket (`zahid-tradebook.firebasestorage.app`).

### 2. Configure Backend Service Account (Required for API & Seed)
1. Go to **Project Settings → Service Accounts → Generate new private key**.
2. Save the downloaded JSON file as:
   ```
   backend/service-account.json
   ```
   *(This filename is already gitignored — never commit it to Git!)*
   Alternatively, paste its minified JSON into `FIREBASE_SERVICE_ACCOUNT_JSON` on your hosting platform (Render, Railway, Cloud Run, Fly.io).

### 3. Deploy Firestore Rules, Indexes & Storage Rules
```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage
```

### 4. Seed the Initial Owner Account
`backend/.env` is already prepared locally (gitignored) from your configuration. Double-check `BOOTSTRAP_ADMIN_PHONE` and `BOOTSTRAP_ADMIN_PASSWORD` in `backend/.env`, then run:

```bash
npm run seed
```

> **Security Warning:** Change your initial bootstrap password immediately after your first sign-in via **Settings → Profile & Security → Change Password**.

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Build shared package and run both API (port 4000) & Web (port 5173)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Using Firebase Emulators (Optional Offline Dev)
```bash
npx -y firebase-tools@latest emulators:start
```
Set `VITE_USE_FIREBASE_EMULATORS=true` in `frontend/.env` and pass `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` and `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` when running the backend.

---

## Testing & Verification

```bash
# Type-check & build all three workspaces
npm run build

# Run deterministic P/L calculator, lot-size, partial-exit, analytics & insight unit tests
npm test
```

---

## Key Modules Implemented

1. **Dashboard** — 12 financial KPI cards, 8 performance indicators, 7 interactive Recharts visualizations, date range filter, and empty-account onboarding.
2. **Trade Journal & Quick Trade Entry** — 30-second trade entry, edit/duplicate/view/delete with confirmation, search/filter/pagination, CSV export, live P/L preview, contract lot sizes for Options/Futures, partial exits, configurable brokerage schedule, mistakes tagging, and Firebase Storage screenshot uploads.
3. **Daily Trading Journal (`/daily-journal`)** — Digital notebook matching the physical journal structure (opening plan, trade ledger, watchlist rows, closing summary, observations) saved independently of trades.
4. **Trading Calendar (`/calendar`)** — Color-coded monthly grid (green/red/grey) with session detail modal and monthly summary strip.
5. **Performance Analytics (`/analytics`)** — Profit factor, expectancy, recovery factor, drawdown, weekday/hour/instrument/strategy/condition breakdowns, and data-backed behavioral pattern detection.
6. **Trading Psychology (`/psychology`)** — Pre-market check-in, post-market discipline checklist, fear/greed & impulsive/revenge tracking, and mood vs P/L chart.
7. **Mistake Tracker (`/mistakes`)** — Frequency chart, financial impact aggregation (standalone + trade-tagged), month-over-month delta, and improvement score.
8. **Watchlist & Trade Planner (`/watchlist`)** — Planned entry/target/SL with automatic R:R, statuses, and one-click conversion into a live trade.
9. **Automated Reports (`/reports`)** — Daily, Weekly, Monthly, and Yearly report generation with real data-backed personal feedback plus **PDF** (`jspdf`) and **CSV** exports.
10. **Zahid's Trading Insights (`/insights`)** — Deterministic Q&A analyst answering natural-language questions strictly from recorded data (never fabricates stats or generates trade signals).
11. **Settings & Multi-User Management (`/settings`)** — Capital, currency, timezone, risk limits, brokerage schedule, notification rules, profile/password/mobile management, full JSON backup export, and Owner/Admin user management (`owner`, `admin`, `trader`, `viewer`).

---

## Deployment Checklist

1. **Frontend:** Build with `npm run build --workspace=frontend` and deploy via:
   ```bash
   npx -y firebase-tools@latest deploy --only hosting
   ```
   Set `VITE_API_BASE_URL` to your deployed backend HTTPS URL before building.
2. **Backend:** Deploy `backend/` to Cloud Run, Railway, Render, or a VPS with `NODE_ENV=production`, `DEV_EXPOSE_RESET_CODE=false`, `FRONTEND_ORIGIN=https://zahid-tradebook.web.app`, and `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. **Security Rules:** Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules` before going live.
