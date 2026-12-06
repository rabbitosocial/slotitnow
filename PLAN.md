# Slot It — Phase 1 Technical Plan

## Current State (What's Built)
- ✅ Next.js 16 scaffold with App Router + Tailwind CSS
- ✅ Firebase config (`src/lib/firebase.ts`)
- ✅ Stripe product/price IDs for 3 tiers (`src/lib/stripe.ts`)
- ✅ Landing page (`/`) with hero, features, booking URL preview
- ✅ Pricing page (`/pricing`) with 3-tier cards
- ✅ Rabbito CRM theme (orange primary #E39C43, periwinkle accent #ABABED, dark mode)
- ✅ Geist font family
- ✅ "Powered by Rabbito" footer
- ✅ Firebase App Hosting (auto-deploy on push to `main`)
- ✅ GitHub repo: rabbitosocial/slotitnow

---

## Architecture Overview

```
┌─────────────────────────────────────────────────┐
│                   FRONTEND                       │
│            Next.js 16 (App Router)               │
│                                                  │
│  Public        Auth'd Dashboard    API Routes    │
│  /{username}   /dashboard          /api/...      │
│  /pricing      /dashboard/events                 │
│  /login        /dashboard/calendar               │
│  /signup       /dashboard/settings               │
│                /dashboard/billing                 │
└──────────┬──────────────┬──────────────┬─────────┘
           │              │              │
     ┌─────▼─────┐  ┌────▼────┐  ┌─────▼──────┐
     │ Firebase   │  │Firestore│  │  Stripe    │
     │ Auth       │  │   DB    │  │  Billing   │
     └───────────┘  └─────────┘  └────────────┘
```

---

## 1. Data Model (Firestore)

### `users` collection
```typescript
interface User {
  uid: string;                    // Firebase Auth UID
  email: string;
  displayName: string;
  username: string;               // unique slug for /{username}
  avatarUrl?: string;
  timezone: string;               // IANA timezone, e.g. "America/Toronto"
  plan: "free" | "pro" | "team";
  stripeCustomerId?: string;      // Stripe customer ID
  stripeSubscriptionId?: string;  // Active subscription ID
  onboardingComplete: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `availability` collection (subcollection of users)
```typescript
// users/{uid}/availability/{ruleId}
interface AvailabilityRule {
  id: string;
  dayOfWeek: number;              // 0=Sunday, 1=Monday, etc.
  startTime: string;              // "09:00" (24h format)
  endTime: string;                // "17:00"
  enabled: boolean;
}
```

### `eventTypes` collection (subcollection of users)
```typescript
// users/{uid}/eventTypes/{eventTypeId}
interface EventType {
  id: string;
  name: string;                   // "30-Minute Meeting"
  slug: string;                   // "30-min" → /{username}/30-min
  description?: string;
  duration: number;               // minutes (15, 30, 45, 60, etc.)
  bufferBefore: number;           // minutes
  bufferAfter: number;            // minutes
  color: string;                  // hex color for calendar display
  location: "google_meet" | "phone" | "in_person" | "custom";
  customLocation?: string;
  maxBookingsPerDay?: number;     // null = unlimited
  active: boolean;
  createdAt: Timestamp;
}
```

### `bookings` collection
```typescript
interface Booking {
  id: string;
  hostUid: string;                // the Slot It user
  eventTypeId: string;
  guestName: string;
  guestEmail: string;
  guestTimezone: string;
  startTime: Timestamp;           // UTC
  endTime: Timestamp;             // UTC
  status: "confirmed" | "cancelled" | "rescheduled";
  meetLink?: string;              // Google Meet link
  googleEventId?: string;         // synced Google Calendar event ID
  cancelToken: string;            // for tokenized cancel/reschedule links
  notes?: string;
  createdAt: Timestamp;
}
```

### `teams` collection (Phase 3, but schema now for planning)
```typescript
interface Team {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
  roundRobinEnabled: boolean;
  roundRobinLastIndex: number;    // tracks rotation
  createdAt: Timestamp;
}
```

---

## 2. Route Structure

### Public Routes (no auth required)
```
/                     → Landing page (exists)
/pricing              → Pricing tiers (exists)
/login                → Email/password + Google login
/signup               → Registration + username pick
/{username}           → Public profile — lists active event types
/{username}/{slug}    → Booking page for specific event type
/booking/confirm/{id} → Booking confirmation page
/booking/cancel/{token} → Cancel/reschedule via tokenized link
```

### Protected Routes (auth required)
```
/dashboard            → Overview: upcoming bookings, quick stats
/dashboard/events     → Manage event types (CRUD)
/dashboard/calendar   → Calendar view (react-big-calendar, ported from CRM)
/dashboard/availability → Set weekly availability hours
/dashboard/settings   → Profile, timezone, username
/dashboard/billing    → Current plan, upgrade/downgrade, Stripe portal
```

### API Routes
```
/api/auth/session     → Verify Firebase token, set session cookie
/api/availability/{username}  → GET available slots for a date range
/api/bookings         → POST create booking, GET list bookings
/api/bookings/{id}    → GET/PATCH/DELETE booking
/api/stripe/checkout  → POST create Stripe Checkout session
/api/stripe/portal    → POST create Stripe Billing Portal session
/api/stripe/webhook   → POST Stripe webhook handler
```

---

## 3. Auth Flow (Firebase Auth)

### reCAPTCHA v3
- All public forms (signup, login, booking) protected by Google reCAPTCHA v3
- Invisible — no user friction, score-based bot detection
- Client: load reCAPTCHA script, get token before submit
- Server: verify token via `https://www.google.com/recaptcha/api/siteverify`
- Reject submissions with score < 0.5
- Env vars: `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY`

### Registration (`/signup`)
1. User enters email, password, display name
2. reCAPTCHA v3 token generated + verified server-side
3. Firebase `createUserWithEmailAndPassword()`
4. User picks a unique username (validated against Firestore)
5. Create Firestore `users` doc with plan: "free"
6. Create default availability rules (Mon-Fri 9am-5pm)
7. Create a default event type ("30 Minute Meeting")
8. Redirect to `/dashboard`

### Login (`/login`)
1. reCAPTCHA v3 token generated + verified server-side
2. Email/password via Firebase `signInWithEmailAndPassword()`
3. Google Sign-In option via `signInWithPopup()` (optional, Phase 1 nice-to-have)
4. Redirect to `/dashboard`

### Session Management
- Firebase Auth token in client-side context (React Context / Provider)
- API routes verify token via Firebase Admin SDK
- Middleware protects `/dashboard/*` routes
- `AuthProvider` wraps the app, provides `useAuth()` hook

### Key Files
```
src/lib/firebase.ts           → Client SDK init (exists)
src/lib/firebase-admin.ts     → Admin SDK init (server-side)
src/contexts/AuthContext.tsx   → AuthProvider + useAuth hook
src/middleware.ts              → Route protection
```

---

## 4. Availability Engine

### Slot Computation Algorithm
```
Available Slots = Availability Rules
                  MINUS existing Slot It bookings
                  MINUS buffer times
                  MINUS [Google Calendar busy times — Pro/Team only, Phase 2]
```

### Free Tier (Phase 1)
1. Host sets weekly availability: e.g., Mon-Fri 9:00-17:00 EST
2. Guest requests slots for a date range
3. Engine:
   a. Generate all possible slots from availability rules
   b. Subtract existing bookings for the host in that range
   c. Apply buffer times (before/after each booking)
   d. Apply max bookings per day limit
   e. Return available time slots

### API: `GET /api/availability/{username}?date=2026-12-10&days=7&eventType=30-min`
```json
{
  "timezone": "America/Toronto",
  "slots": {
    "2026-12-10": ["09:00", "09:30", "10:00", "10:30", ...],
    "2026-12-11": ["09:00", "09:30", "10:00", ...],
    ...
  }
}
```

---

## 5. Booking Flow

### Guest Experience (/{username}/{slug})
1. Guest lands on booking page — sees event type info (name, duration, description)
2. Guest picks a date → available time slots load
3. Guest picks a time slot
4. Guest enters: name, email, timezone, optional notes
5. reCAPTCHA v3 token generated + verified server-side
6. Submit → `POST /api/bookings`
6. Backend:
   a. Verify reCAPTCHA v3 score (reject bots)
   b. Re-verify slot is still available (prevent race condition)
   c. Create booking in Firestore
   d. Generate Google Meet link (via Google Calendar API, if host is Pro+)
   e. Send confirmation email to guest + host (with .ics attachment)
   f. Return booking confirmation
7. Redirect to `/booking/confirm/{id}` — shows details + "Add to Calendar" link

### Cancel/Reschedule
- Each booking gets a unique `cancelToken`
- Email includes link: `slotitnow.com/booking/cancel/{token}`
- Guest can cancel or pick a new time
- Host gets notification of cancellation

---

## 6. Stripe Integration

### Checkout Flow
1. User clicks "Upgrade to Pro" on `/dashboard/billing`
2. Frontend calls `POST /api/stripe/checkout` with `priceId`
3. Backend creates Stripe Checkout Session with:
   - `customer` (create or reuse Stripe customer)
   - `mode: "subscription"`
   - `success_url` / `cancel_url`
4. Frontend redirects to Stripe Checkout
5. After payment → Stripe webhook fires

### Webhook Handler (`POST /api/stripe/webhook`)
Events to handle:
- `checkout.session.completed` → Update user plan in Firestore
- `customer.subscription.updated` → Plan change (upgrade/downgrade)
- `customer.subscription.deleted` → Revert to free plan
- `invoice.payment_failed` → Flag account, send warning

### Billing Portal
- `POST /api/stripe/portal` → creates Stripe Billing Portal session
- User can manage subscription, update payment method, cancel
- Link from `/dashboard/billing`

### Key Config
```
STRIPE_SECRET_KEY          → Server-side (env var / Firebase secret)
STRIPE_WEBHOOK_SECRET      → Webhook signature verification
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY → Client-side
```

---

## 7. Calendar View (`/dashboard/calendar`)

### Tech
- **react-big-calendar** (same as Rabbito CRM)
- **date-fns** for date handling
- **calendar-theme.css** ported from CRM

### Views
- Month / Week / Day / Agenda
- Shows: upcoming bookings + blocked times from availability rules
- Color-coded by event type
- Click to view booking details

### Data Source
- Fetch bookings from Firestore for the visible date range
- Overlay availability rules as background events

---

## 8. Email Notifications

### Phase 1 Emails (via Rabbito's existing email infra or a simple service)
1. **Booking Confirmation** (to guest + host)
   - Meeting details, time, duration
   - Google Meet link (if applicable)
   - .ics calendar attachment
   - Cancel/reschedule link
2. **Cancellation Notice** (to guest + host)
3. **Welcome Email** (on signup)

### Options
- Firebase Extensions (Trigger Email) — simple, integrates with Firestore
- Resend / SendGrid — more control over templates
- Rabbito's existing email service — keep it in-house

**Recommendation:** Start with **Resend** (simple API, React email templates, generous free tier 3k emails/mo). Can migrate to Rabbito's infra later.

---

## 9. Dependencies to Add

```json
{
  "dependencies": {
    "firebase-admin": "^13.x",        // Server-side Firebase
    "react-big-calendar": "^1.20.0",  // Calendar component
    "date-fns": "^4.x",              // Date utilities
    "@tanstack/react-query": "^5.x",  // Data fetching/caching
    "resend": "^4.x",                // Email sending
    "lucide-react": "^0.400+",       // Icons
    "sonner": "^2.x",                // Toast notifications
    "zod": "^3.x",                   // Schema validation
    "nanoid": "^5.x"                 // ID generation (cancel tokens)
  },
  "devDependencies": {
    "@types/react-big-calendar": "^1.x"
  }
}
```

---

## 10. Build Order (Phase 1 Sprint Plan)

### Sprint 1: Auth + Skeleton (Week 1)
- [ ] Firebase Admin SDK setup (`firebase-admin`)
- [ ] `AuthProvider` context + `useAuth()` hook
- [ ] `/signup` page (email/password + username picker)
- [ ] `/login` page
- [ ] Protected route middleware
- [ ] `/dashboard` layout (sidebar nav, header with user info)
- [ ] `/dashboard` overview page (placeholder)
- [ ] Firestore security rules (basic)
- [ ] Shared nav component (public pages)
- [ ] reCAPTCHA v3 setup (site key, server verification helper)

### Sprint 2: Event Types + Availability (Week 2)
- [ ] `/dashboard/events` — list event types
- [ ] Create/edit/delete event type form
- [ ] `/dashboard/availability` — weekly schedule editor
- [ ] Default availability on signup (Mon-Fri 9-5)
- [ ] Default event type on signup ("30 Minute Meeting")
- [ ] `/dashboard/settings` — profile, timezone, username

### Sprint 3: Booking Engine (Week 3)
- [ ] `GET /api/availability/{username}` — slot computation
- [ ] `/{username}` — public profile page (list event types)
- [ ] `/{username}/{slug}` — booking page (date picker → time slots → form)
- [ ] `POST /api/bookings` — create booking with race-condition guard
- [ ] `/booking/confirm/{id}` — confirmation page
- [ ] Booking creates Firestore doc

### Sprint 4: Calendar + Email (Week 4)
- [ ] `/dashboard/calendar` — react-big-calendar with CRM theme
- [ ] Display bookings on calendar
- [ ] Booking detail view (click event)
- [ ] Email: booking confirmation (guest + host)
- [ ] Email: cancellation notice
- [ ] .ics file generation
- [ ] Cancel/reschedule via tokenized link

### Sprint 5: Stripe + Polish (Week 5)
- [ ] `POST /api/stripe/checkout` — create checkout session
- [ ] `POST /api/stripe/webhook` — handle subscription events
- [ ] `POST /api/stripe/portal` — billing portal
- [ ] `/dashboard/billing` — current plan, upgrade CTA
- [ ] Plan-gated features (event type limits on Free)
- [ ] Loading states, error handling, empty states
- [ ] Mobile responsive pass
- [ ] SEO meta tags on all pages

### Sprint 6: QA + Launch Prep (Week 6)
- [ ] End-to-end booking flow testing
- [ ] Stripe test mode → live mode cutover
- [ ] Custom domain (slotitnow.com) → Firebase App Hosting
- [ ] Firestore security rules audit
- [ ] Rate limiting on public APIs
- [ ] 404/error pages
- [ ] Analytics (simple page views)
- [ ] README + env docs

---

## 11. Environment Variables

### Client-side (NEXT_PUBLIC_*)
```
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyCpe7CQr9pinlaI5dA2_Z_c6ZKUXdkT0Ms
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=slotitnow.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=slotitnow
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
NEXT_PUBLIC_APP_URL=https://slotitnow.com
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=6L...
```

### Server-side (secrets)
```
FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account",...}
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
RESEND_API_KEY=re_...
RECAPTCHA_SECRET_KEY=6L...
```

---

## 12. What We're NOT Building in Phase 1
- ❌ Google Calendar sync (Phase 2)
- ❌ Google Meet auto-generation (Phase 2 — will use Calendar API)
- ❌ Team features / round-robin (Phase 3)
- ❌ Embed widget (Phase 2)
- ❌ SMS reminders (Phase 2)
- ❌ Custom intake questions (Phase 2)
- ❌ Webhooks / Zapier (Phase 4)
- ❌ Payment collection for paid meetings (Phase 4)
- ❌ Analytics dashboard (Phase 4)

---

## Decision Log

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Database | Firestore | Already using Firebase Auth; natural fit, real-time, serverless |
| Calendar UI | react-big-calendar | Proven in Rabbito CRM, can port theme directly |
| Email | Resend | Simple, React templates, free tier, easy migration later |
| Session mgmt | Firebase Auth client SDK + Admin verify | No custom session needed, Firebase handles token refresh |
| Availability engine | Custom (Firestore-backed) | Google Calendar Appointment Scheduling has no API — confirmed |
| ID generation | nanoid | Short, URL-safe tokens for cancel/reschedule links |
| Validation | Zod | Type-safe, composable, works with both client + server |
| State management | React Query + Context | Lightweight, no Redux overhead |
