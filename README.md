# ⚖️ DROITS — Escrow-Based Construction Marketplace


## 📋 Table of Contents

1. [What is DROITS?](#1-what-is-droits)
2. [The Problem DROITS Solves](#2-the-problem-droits-solves)
3. [How DROITS Works](#3-how-droits-works)
4. [Key Features](#4-key-features)
5. [Tech Stack — Every Technology Explained](#5-tech-stack--every-technology-explained)
6. [Full System Architecture](#6-full-system-architecture)
7. [Backend Logic — Deep Dive](#7-backend-logic--deep-dive)
8. [Database Schema — Complete Guide](#8-database-schema--complete-guide)
9. [Payment & Escrow Flow](#9-payment--escrow-flow)
10. [Authentication & Role System](#10-authentication--role-system)
11. [API Reference](#11-api-reference)
12. [Project Folder Structure](#12-project-folder-structure)
13. [Installation & Setup Guide](#13-installation--setup-guide)
14. [Running the Project](#14-running-the-project)
15. [Environment Variables Reference](#15-environment-variables-reference)
16. [Deployment Guide](#16-deployment-guide)
17. [User Flows — Step by Step](#17-user-flows--step-by-step)
18. [Security Architecture](#18-security-architecture)
19. [Legal & Compliance](#19-legal--compliance)
20. [Contributing](#20-contributing)
21. [License](#21-license)

---



## 1. What is DROITS?

DROITS is **India's first escrow-based construction marketplace** that connects builders and contractors while holding project funds securely in escrow. It is a full-stack web platform that solves the deep trust deficit in India's ₹640 billion construction industry.

### In Simple Terms

Think of DROITS as the **Upwork for construction in India** — but with a bank-backed escrow system instead of a credit card payment flow. DROITS sits between a builder and a contractor, holds the project money safely, and only releases it when specific work milestones are verified and approved.

### Who Uses DROITS?

| User Type | Who They Are | What They Do on DROITS |
|-----------|-------------|---------------------|
| **Builder** | Property owners, developers, firms who need construction work done | Post projects, hire contractors, approve milestone payments |
| **Contractor** | Civil engineers, construction firms, skilled tradespeople | Browse projects, apply for work, submit milestone proof, get paid |
| **Admin** | DROITS platform staff | Verify escrow payments, resolve disputes, manage KYC, oversee platform |

---

## 2. The Problem DROITS Solves

India's construction industry suffers from a fundamental trust problem that costs billions of rupees every year:

```
THE BUILDER'S PROBLEM:
┌─────────────────────────────────────────────────────────────┐
│ "I won't pay advance because what if the contractor         │
│  disappears with my money or delivers poor quality work?"   │
└─────────────────────────────────────────────────────────────┘

THE CONTRACTOR'S PROBLEM:
┌─────────────────────────────────────────────────────────────┐
│ "I finished all the work but the builder keeps delaying     │
│  my payment for weeks or months. I can't pay my workers."   │
└─────────────────────────────────────────────────────────────┘

THE RESULT:
  No trust → No advance → No work starts → Project delays
  OR
  Work done → Builder delays → Contractor can't pay workers → Disputes
```

### DROITS's Solution

```
WITH DROITS:
┌──────────────┐     ┌─────────────────────────┐     ┌────────────────┐
│   BUILDER    │────▶│   DROITS ESCROW ACCOUNT │────▶│  CONTRACTOR    │
│              │     │                         │     │                │
│ Deposits     │     │ Money locked safely.    │     │ Gets paid      │
│ full project │     │ Neither party can       │     │ immediately    │
│ budget       │     │ touch it until          │     │ after each     │
│ upfront      │     │ milestone is approved   │     │ milestone is   │
│              │     │                         │     │ approved       │
└──────────────┘     └─────────────────────────┘     └────────────────┘
```

**Result:** Builder is protected (pays only for completed work). Contractor is protected (money is already locked and guaranteed before starting).

---

## 3. How DROITS Works

### The Core Flow — 8 Steps

```
STEP 1: Builder posts a project
        ↓
        Builder defines: title, budget, milestones, requirements
        e.g., "Sharma Residence — ₹24,50,000 — 5 milestones"

STEP 2: Builder funds escrow
        ↓
        Builder transfers full project budget to DROITS's
        designated bank escrow account via NEFT/RTGS
        Admin verifies the bank transfer screenshot + UTR number
        Project status → FUNDED ✅

STEP 3: Contractor discovers and applies
        ↓
        Verified contractors browse open projects
        Submit application with cover message
        Builder reviews all applications

STEP 4: Builder assigns contractor
        ↓
        Builder selects one contractor
        Contractor gets notified: "You're hired! 🎉"
        Project status → IN PROGRESS

STEP 5: Contractor completes Milestone 1
        ↓
        Contractor does the actual construction work
        Uploads photo/video proof of completion
        Milestone status → SUBMITTED

STEP 6: Builder reviews and approves
        ↓
        Builder sees photos/videos
        Verifies work is done correctly
        Clicks "Approve & Release Payment"
        Confirms with OTP

STEP 7: DROITS releases payment automatically
        ↓
        Gross Amount: ₹4,90,000
        TDS (1%):    -₹4,900
        Platform Fee:-₹12,250
        Net to Contractor: ₹4,72,850

STEP 8: Repeat for all milestones
        ↓
        Steps 5-7 repeat for each milestone
        All milestones done → Project COMPLETED
        Builder rates contractor → Contractor rates builder
```

### Dispute Resolution Flow

```
If builder rejects a milestone:
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│  Builder rejects                                                │
│       ↓                                                         │
│  Contractor gets reason, fixes and resubmits                    │
│       ↓                                                         │
│  If still unresolved → Builder raises formal dispute            │
│       ↓                                                         │
│  Contractor has 48 hours to respond with evidence               │
│       ↓                                                         │
│  DROITS Admin reviews both sides (photos, statements, chat)     │
│       ↓                                                         │
│  Admin decides: Release payment / Refund to builder / Split     │
│       ↓                                                         │
│  Both parties notified. Decision is final.                      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Key Features

### For Builders
- ✅ Post projects with custom milestone definitions
- ✅ Browse Aadhaar + GST verified contractors
- ✅ Secure bank escrow — money protected until work done
- ✅ Approve/reject milestones with photo/video proof
- ✅ Raise disputes with evidence upload
- ✅ Full payment history with TDS certificates
- ✅ Rate and review contractors
- ✅ Private project notes
- ✅ Download escrow statements for CA/accountant

### For Contractors
- ✅ Browse open projects with smart filters
- ✅ Submit detailed applications with cover message
- ✅ Receive project invitations from builders
- ✅ Submit milestone proof (photos, videos, documents)
- ✅ Guaranteed payment — money already in escrow
- ✅ Dispute mechanism if builder is unfair
- ✅ Public profile with ratings and work history
- ✅ KYC verification badge (increases hiring chances)
- ✅ Earnings dashboard with TDS tracking

### For Admin (DROITS Staff)
- ✅ Verify bank transfer proofs (escrow activation)
- ✅ Resolve disputes between builders and contractors
- ✅ KYC document verification (Aadhaar, GST, BOCW, Insurance)
- ✅ Platform analytics — revenue, user growth, project health
- ✅ User management — ban/unban, role management
- ✅ TDS records management
- ✅ Audit log — every action permanently recorded
- ✅ Broadcast notifications to user segments
- ✅ Live activity feed (real-time platform events)

---

## 5. Tech Stack — Every Technology Explained

### Frontend Technologies

| Technology | Version | Why We Use It | What It Does in DROITS |
|------------|---------|---------------|---------------------|
| **Next.js** | 14 (App Router) | Server-side rendering, file-based routing, API routes in one framework | Entire frontend of all three dashboards (builder, contractor, admin) and landing page |
| **TypeScript** | 5.x | Type safety catches bugs before runtime, better IDE support | All frontend and backend code written in TypeScript |
| **Tailwind CSS** | 3.x | Utility-first CSS, rapid UI development, consistent design | Styling all components — responsive layouts, spacing, typography |
| **GSAP (GreenSock)** | 3.12 | The industry standard for JavaScript animations | Smooth page transitions, staggered card entrances, floating hero elements, counter animations |
| **Recharts** | 2.x | React-native charting library built on D3 | All charts — escrow flow, user growth, revenue, dispute rates in dashboards |
| **Lucide React** | Latest | Clean, consistent icon library | All icons throughout the interface |
| **Axios** | 1.6 | HTTP client with interceptors for auth token injection | All API calls from frontend to backend |
| **React Hot Toast** | 2.4 | Beautiful notification toasts | Success/error/loading notifications |
| **Zustand** | 4.4 | Lightweight state management | Global state: notification counts, user profile, theme |
| **Syne** font | Google Fonts | Bold, geometric display font | All headings throughout the platform |
| **DM Sans** font | Google Fonts | Clean, readable body font | All body text, labels, descriptions |

### Backend Technologies

| Technology | Version | Why We Use It | What It Does in DROITS |
|------------|---------|---------------|---------------------|
| **Node.js** | 18+ | JavaScript runtime on server, same language as frontend | Runs the entire Express backend server |
| **Express.js** | 4.18 | Minimal, flexible Node.js web framework | Handles all HTTP routing, middleware chain |
| **TypeScript** | 5.x | Type-safe backend code | Catches errors at compile time in all route handlers |
| **Zod** | 3.22 | Schema validation library | Validates every request body before processing — prevents bad data |
| **Multer** | 1.4 | File upload middleware for Express | Handles multipart/form-data for photo/video/document uploads |
| **Helmet.js** | 7.1 | Security headers middleware | Adds HTTP security headers to every response |
| **CORS** | 2.8 | Cross-Origin Resource Sharing | Restricts API access to only the frontend domain |
| **express-rate-limit** | 7.1 | Rate limiting middleware | Prevents API abuse — 100 req/15min general, stricter for auth |
| **Morgan** | 1.10 | HTTP request logger | Logs every request in development for debugging |
| **dotenv** | 16.3 | Environment variable loader | Loads .env file values into process.env |

### Database & Storage

| Technology | Why We Use It | What It Does in DROITS |
|------------|---------------|---------------------|
| **Supabase** | Managed PostgreSQL with real-time capabilities, free tier, excellent DX | Primary database for all platform data — users, projects, milestones, transactions |
| **PostgreSQL** | Battle-tested relational database, excellent for financial data with ACID compliance | Underlying database engine via Supabase |
| **Cloudinary** | Purpose-built media storage and transformation CDN | Stores all uploaded files — KYC documents, milestone proof photos/videos, payment screenshots |

### Authentication & Security

| Technology | Why We Use It | What It Does in DROITS |
|------------|---------------|---------------------|
| **Clerk** | Complete authentication platform with pre-built UI components | User sign-up, sign-in, JWT tokens, role metadata (builder/contractor/admin), session management |
| **@clerk/nextjs** | Clerk SDK for Next.js | Frontend auth hooks (useUser, useAuth), middleware route protection |
| **@clerk/clerk-sdk-node** | Clerk SDK for Node.js/Express | Backend JWT verification, user metadata updates via API |

### Development Tools

| Tool | Purpose |
|------|---------|
| **ts-node-dev** | TypeScript development server with hot reload for backend |
| **ESLint** | Code quality and consistency enforcement |
| **Prettier** | Code formatting |

---

## 6. Full System Architecture

### High-Level Architecture Diagram

```
┌────────────────────────────────────────────────────────────── ───────┐
│                         INTERNET / CLIENT                            │
│                                                                      │
│  Builder Browser    Contractor Browser    Admin Browser              │
│       │                    │                   │                     │
└───────┼────────────────────┼───────────────────┼─────────────────────┘
        │                    │                   │
        ▼                    ▼                   ▼
┌─────────────────────────────────────────────────────────────── ──────┐
│                     NEXT.JS 14 FRONTEND                              │
│                    (Vercel / Cloud Host)                             │
│                                                                      │
│  ┌─────────────┐  ┌──────────────────┐  ┌──────────────────────┐     │
│  │  /builder/* │  │  /contractor/*   │  │      /admin/*        │     │
│  │  Dashboard  │  │  Dashboard       │  │      Dashboard       │     │
│  └─────────────┘  └──────────────────┘  └──────────────────────┘     │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐     │
│  │                    SHARED COMPONENTS                        │     │
│  │  Navbar | Sidebar | Modals | Forms | Charts | Tables        │     │
│  └─────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐     │
│  │                    MIDDLEWARE (middleware.ts)               │     │
│  │  Role-based routing | Auth check | Redirect logic           │     │
│  └─────────────────────────────────────────────────────────────┘     │
└────────────────────────────┬────────────────────────────────────────-┘ 
                             │ HTTPS API Calls
                             │ (Axios + JWT Bearer Token)
                             ▼
┌────────────────────────────────────────────────────────────────────-─┐
│                   EXPRESS.JS BACKEND API                             │
│                  (Railway / Render / VPS)                            │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────┐        │
│  │                    MIDDLEWARE CHAIN                      │        │
│  │  Helmet → CORS → Rate Limiter → Morgan → Express.json    │        │
│  └──────────────────────────────────────────────────────────┘        │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────┐        │
│  │                    AUTH MIDDLEWARE                        │       │
│  │  requireAuth: Clerk JWT verify → syncAndGetUser          │        │
│  │  requireAdmin: role check = 'admin'                      │        │
│  └──────────────────────────────────────────────────────────┘        │
│                                                                      │
│  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────┐        │
│  │/api/    │ │/api/     │ │/api/     │ │/api/     │ │/api/  │        │
│  │auth     │ │projects  │ │milestone │ │payments  │ │admin  │        │
│  └────┬────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └───┬───┘        │
│       │           │            │            │           │            │
│  ┌────▼───────────▼────────────▼─────────────▼───────────▼──────┐    │
│  │                    SERVICES LAYER                            │    │
│  │   supabase.service.ts  |  user.service.ts  |  audit.service  │    │
│  └───────────────────────────────────────────────────────────────    │
└──────────────────┬──────────────────────┬───────────────────────────┘
                   │                      │
        ┌──────────▼──────────┐   ┌────────▼──────────┐
        │     SUPABASE         │  │    CLOUDINARY      │
        │   (PostgreSQL DB)    │  │  (File Storage)    │
        │                      │  │                    │
        │  users               │  │  /droits/avatars/  │
        │  projects            │  │  /droits/kyc-docs/ │
        │  milestones          │  │  /droits/proof/    │
        │  transactions        │  │  /droits/payment-  │
        │  disputes            │  │   proofs/          │
        │  notifications       │  └────────────────────┘
        │  audit_log           │
        │  + 12 more tables    │
        └──────────────────────┘
                   │
        ┌──────────▼──────────┐
        │       CLERK          │
        │  (Auth Provider)     │
        │                      │
        │  User sessions       │
        │  JWT tokens          │
        │  publicMetadata:     │
        │   { role: 'builder'} │
        └──────────────────────┘
```

### Request Lifecycle Diagram

```
User clicks "Approve Milestone" button
            │
            ▼
LoadingButton component sets loading=true
            │
            ▼
axios.put('/api/milestones/:id/approve', {}, {
  headers: { Authorization: 'Bearer <clerk_jwt>' }
})
            │
            ▼ (network request)
Express Backend receives request
            │
            ▼
MIDDLEWARE CHAIN:
  1. helmet() — adds security headers
  2. cors() — validates origin
  3. rateLimit() — checks request count
  4. express.json() — parses body
  5. morgan() — logs request
            │
            ▼
requireAuth middleware:
  - getAuth(req) → extract Clerk userId
  - syncAndGetUser(clerkUserId) → upsert to DB, return DB user
  - Attach dbUser to request
            │
            ▼
Route Handler: PUT /api/milestones/:id/approve
  1. Get milestone from DB
  2. Verify project.builder_id === req.dbUser.id
  3. Verify milestone.status === 'submitted'
  4. Calculate: TDS, platform fee, net amount
  5. Update milestone.status = 'paid'
  6. Insert transaction record
  7. Notify contractor (insert notification)
  8. Check if all milestones paid → update project to 'completed'
  9. Log to audit_log
  10. Return { success: true, net_amount }
            │
            ▼ (response)
Frontend receives { success: true, net_amount: 472850 }
            │
            ▼
useEffect refetches milestones
GSAP animates new 'PAID' status badge appearing
showToast.success("₹4,72,850 released to contractor ✅")
LoadingButton sets loading=false
```

---

## 7. Backend Logic — Deep Dive

### Route Structure

```
backend/src/routes/
├── auth.routes.ts          — User sync, role setting, OTP
├── project.routes.ts       — CRUD for projects, contractor assignment
├── milestone.routes.ts     — Milestone management, submit/approve/reject
├── payment.routes.ts       — Escrow summary, transactions, fund requests
├── contractor.routes.ts    — Browse contractors, send invitations
├── contractor-dashboard.routes.ts  — Contractor's own dashboard
├── dispute.routes.ts       — Raise/respond/withdraw disputes
├── notification.routes.ts  — Get/read/delete notifications
├── analytics.routes.ts     — Charts and statistics
├── settings.routes.ts      — Profile, bank details
├── upload.routes.ts        — File uploads to Cloudinary
├── admin.routes.ts         — All admin panel endpoints
└── utils.routes.ts         — IFSC lookup, utilities
```

### Critical Service: syncAndGetUser

This is the most important function in the entire backend. Every protected endpoint calls it first.

```
syncAndGetUser(clerkUserId: string)
│
├── STEP 1: Call Clerk API
│   clerkClient.users.getUser(clerkUserId)
│   Returns: { emailAddresses, firstName, lastName, publicMetadata }
│
├── STEP 2: Upsert to Supabase users table
│   ON CONFLICT (clerk_id) DO UPDATE
│   This creates user on first call, updates on subsequent calls
│   Ensures DB user always exists before any operation
│
└── STEP 3: Return DB user
    { id: UUID, role: string, email: string, full_name: string }
    This UUID is used as builder_id / contractor_id in all tables

WHY IS THIS NEEDED?
  Clerk manages authentication (login, sessions, passwords)
  Supabase manages application data (projects, milestones, etc.)
  
  These are two separate systems. When a builder creates a project,
  the project needs builder_id which is the Supabase UUID, not the
  Clerk string ID. syncAndGetUser bridges this gap.
```

### Payment Release Logic — The Most Critical Code

```
PUT /api/milestones/:id/approve
│
├── SECURITY CHECKS:
│   1. Get milestone + project from DB
│   2. Verify project.builder_id === current user's DB id
│      → Prevents contractor from approving their own milestones
│   3. Verify milestone.status === 'submitted'
│      → Prevents double-payment on already paid milestones
│
├── FINANCIAL CALCULATION:
│   grossAmount = milestone.amount (e.g., ₹4,90,000)
│   tdsRate = contractor_type === 'company' ? 0.02 : 0.01
│   tdsAmount = Math.round(grossAmount × tdsRate)     → ₹4,900
│   platformFee = Math.round(grossAmount × 0.025)    → ₹12,250
│   netAmount = grossAmount - tdsAmount - platformFee → ₹4,72,850
│
│   NOTE: Math.round() is critical for financial calculations.
│   Never use floating point arithmetic with money.
│   ₹4,90,000 × 0.025 = ₹12,250.00 exactly → safe with round()
│
├── DATABASE OPERATIONS (in order):
│   1. UPDATE milestones SET status='paid', approved_at=now(), paid_at=now()
│   2. INSERT transactions (gross, tds, fee, net, status='completed')
│   3. [IF all milestones paid] UPDATE projects SET status='completed'
│   4. INSERT notification for contractor
│   5. INSERT audit_log entry
│
└── RETURN: { success: true, gross_amount, net_amount, tds_amount, platform_fee }
```

### Middleware Chain Explained

```
Every request passes through this chain in order:

                    REQUEST
                       │
                       ▼
              ┌────────────────┐
              │    helmet()    │  Adds 10+ security HTTP headers
              │                │  X-Frame-Options: DENY
              │                │  X-Content-Type-Options: nosniff
              └───────┬────────┘
                      │
                      ▼
              ┌────────────────┐
              │    cors()      │  Checks Origin header
              │                │  Only allows FRONTEND_URL domain
              │                │  Blocks requests from other origins
              └───────┬────────┘
                      │
                      ▼
              ┌────────────────┐
              │ rateLimit()    │  Counts requests per IP per window
              │                │  /api/auth: 5 per 10 minutes
              │                │  /api/payments: 20 per hour
              │                │  General: 100 per 15 minutes
              └───────┬────────┘
                      │
                      ▼
              ┌────────────────┐
              │ express.json() │  Parses JSON request body
              │                │  Sets req.body
              └───────┬────────┘
                      │
                      ▼
              ┌────────────────┐
              │   morgan()     │  Logs: "POST /api/projects 201 45ms"
              │                │  Only in development
              └───────┬────────┘
                      │
                      ▼
              ┌────────────────┐
              │ requireAuth()  │  Extracts Clerk JWT from header
              │                │  Verifies signature with Clerk SDK
              │                │  Calls syncAndGetUser()
              │                │  Attaches req.dbUser
              └───────┬────────┘
                      │
                      ▼
              ROUTE HANDLER RUNS
```

---

## 8. Database Schema — Complete Guide

### Entity Relationship Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│                        USERS TABLE                               │
│  id (UUID PK) | clerk_id | email | full_name | role              │
│  city | state | rating | aadhaar_verified | gst_number           │
│  specializations[] | bio | is_active | ban_reason                │
└──────────────────────────┬───────────────────────────────────────┘
                           │
            ┌──────────────┴──────────────┐
            │ (builder_id)                │ (contractor_id)
            ▼                             ▼
┌───────────────────────┐    ┌───────────────────────────────────┐
│    PROJECTS TABLE     │    │         PROJECTS TABLE            │
│  id (UUID PK)         │    │  (same table, contractor FK)      │
│  title                │    └───────────────────────────────────┘
│  description          │
│  builder_id (FK→users)│───────────────────────┐
│  contractor_id(FK→usr)│                        │
│  project_type         │                        │
│  total_amount         │                        │
│  escrow_amount        │                        │
│  status               │                        │
│  start_date/end_date  │                        │
│  requirements (JSONB) │                        │
└──────────┬────────────┘                        │
           │                                     │
    ┌──────┴──────┐                    ┌─────────▼────────────┐
    │             │                    │   TRANSACTIONS TABLE │
    ▼             ▼                    │  id | project_id     │
┌────────┐ ┌──────────┐                │  milestone_id        │
│MILESTON│ │DISPUTES  │                │  from_user_id        │
│ES TABLE│ │TABLE     │                │  to_user_id          │
│        │ │          │                │  amount              │
│id      │ │id        │                │  platform_fee        │
│project_│ │project_id│                │  tds_amount          │
│id      │ │milestone_│                │  net_amount          │
│title   │ │id        │                │  type                │
│amount  │ │raised_by │                │  status              │
│status  │ │status    │                │  created_at          │
│sequenc.│ │descript. │                └──────────────────── ─┘
│proof_  │ │evidence[]│
│url     │ └──────────┘
│submitt.│
│paid_at │
└────────┘
```

### Complete Table Definitions

```sql
TABLE: users
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK         Auto-generated, primary key
clerk_id                TEXT UNIQUE     Clerk's user ID (starts with "user_")
email                   TEXT UNIQUE     From Clerk
full_name               TEXT            Builder or contractor's name
role                    TEXT            'builder' | 'contractor' | 'admin'
phone                   TEXT            Indian 10-digit number
city                    TEXT            Current city
state                   TEXT            Indian state name
aadhaar_verified        BOOLEAN         Set to true by admin after KYC
gst_number              TEXT            GST registration number
gst_verified            BOOLEAN         Set to true by admin
pan_number              TEXT            PAN card number
pan_verified            BOOLEAN         Set by admin
profile_photo_url       TEXT            Cloudinary URL
rating                  DECIMAL(3,2)    Average of all reviews (0.00-5.00)
total_reviews           INTEGER         Count of reviews received
specializations         TEXT[]          Array e.g. ['Civil Engineering', 'Plumbing']
bio                     TEXT            Self-description (shown to other party)
experience_level        TEXT            'junior'|'mid'|'senior'|'expert'
years_experience        INTEGER         Self-reported years
available_for_work      BOOLEAN         Contractor toggle for availability
response_rate           INTEGER         % responses (calculated)
bocw_verified           BOOLEAN         BOCW license verified by admin
insurance_verified      BOOLEAN         Insurance document verified
company_name            TEXT            Optional company name
profile_completion      INTEGER         0-100 calculated score
bank_account_holder     TEXT            For refunds
bank_name               TEXT            Bank name
bank_account_masked     TEXT            Last 4 digits only stored
bank_ifsc               TEXT            IFSC code
bank_account_type       TEXT            'savings'|'current'
is_active               BOOLEAN         false = banned
ban_reason              TEXT            Why banned
banned_until            TIMESTAMPTZ     NULL = permanent ban
deleted_at              TIMESTAMPTZ     Soft delete
updated_at              TIMESTAMPTZ     Auto-updated
created_at              TIMESTAMPTZ     Registration timestamp

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TABLE: projects
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK
title                   TEXT            Project name
description             TEXT            Detailed scope of work
builder_id              UUID FK→users   Who posted the project
contractor_id           UUID FK→users   Who is doing the work (NULL if unassigned)
project_type            TEXT            'residential'|'commercial'|'industrial'|'renovation'
city                    TEXT            Project location
state                   TEXT            Indian state
pincode                 TEXT            6-digit pincode
site_address            TEXT            Full site address
total_amount            DECIMAL(15,2)   Total project budget in rupees
escrow_amount           DECIMAL(15,2)   Amount actually deposited (verified by admin)
status                  TEXT            'open'→'funded'→'in_progress'→'completed'|'disputed'|'cancelled'
start_date              DATE            Planned start
end_date                DATE            Planned completion
requirements            JSONB           {specializations, min_rating, gst_required, etc.}
visibility              TEXT            'public'|'private'
note_to_contractors     TEXT            Message shown to contractors on listing
special_requirements    TEXT            Any special site conditions
builder_notes           TEXT            Private notes (only builder sees)
friendly_id             SERIAL          Sequential display ID (#1, #2, #3...)
created_at              TIMESTAMPTZ
updated_at              TIMESTAMPTZ

STATUS FLOW:
  open → [admin verifies escrow] → funded
  funded → [builder assigns contractor] → in_progress
  in_progress → [all milestones paid] → completed
  in_progress → [dispute raised] → disputed (can go back to in_progress)
  open/funded → [builder cancels] → cancelled

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TABLE: milestones
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK
project_id              UUID FK→projects CASCADE DELETE
title                   TEXT            e.g. "Foundation Complete"
description             TEXT            What exactly must be done
amount                  DECIMAL(15,2)   Payment for this milestone
sequence_order          INTEGER         1, 2, 3, 4, 5 — must be done in order
deadline                DATE            When this must be completed
proof_url               TEXT            Primary photo/video URL (Cloudinary)
proof_description       TEXT            Contractor's description when submitting
rejection_reason        TEXT            Builder's reason if rejected
status                  TEXT            See STATUS FLOW below
submitted_at            TIMESTAMPTZ     When contractor submitted proof
approved_at             TIMESTAMPTZ     When builder approved
paid_at                 TIMESTAMPTZ     When payment was released
created_at              TIMESTAMPTZ

STATUS FLOW:
  pending → [contractor submits proof] → submitted
  submitted → [builder approves] → paid
  submitted → [builder rejects] → pending (contractor resubmits)
  
IMPORTANT RULE: Milestone N cannot be submitted until Milestone N-1 is 'paid'.
This is enforced in the PUT /api/milestones/:id/submit endpoint.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TABLE: transactions
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK
project_id              UUID FK→projects CASCADE DELETE
milestone_id            UUID FK→milestones
from_user_id            UUID FK→users   Builder (who escrow comes from)
to_user_id              UUID FK→users   Contractor (who receives payment)
amount                  DECIMAL(15,2)   Gross amount before deductions
platform_fee            DECIMAL(15,2)   2.5% of gross
tds_amount              DECIMAL(15,2)   1% or 2% of gross
net_amount              DECIMAL(15,2)   amount - platform_fee - tds_amount
type                    TEXT            'escrow_deposit'|'milestone_release'|'refund'|'platform_fee'
status                  TEXT            'pending'|'processing'|'completed'|'failed'
utr_number              TEXT            Bank transfer reference (for escrow deposits)
created_at              TIMESTAMPTZ

FINANCIAL INTEGRITY RULE:
  platform_fee + tds_amount + net_amount = amount (exactly)
  This is validated in the approval endpoint before any DB write.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TABLE: disputes
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK
project_id              UUID FK→projects
milestone_id            UUID FK→milestones
raised_by               UUID FK→users   Who raised the dispute
description             TEXT            Description of the issue (min 50 chars)
evidence_urls           TEXT[]          Array of Cloudinary URLs for photos/docs
status                  TEXT            See STATUS FLOW below
resolution_notes        TEXT            Admin's public resolution message
admin_notes             TEXT            Admin's private internal notes
admin_decision          TEXT            'release_to_contractor'|'refund_to_builder'|'split'
resolved_at             TIMESTAMPTZ
created_at              TIMESTAMPTZ

STATUS FLOW:
  open → [contractor responds] → under_review
  under_review → [admin decides] → resolved_builder | resolved_contractor
  open/under_review → admin can escalate → escalated
  open → [raiser withdraws] → withdrawn

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TABLE: escrow_funding_requests
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Column                  Type            Notes
─────────────────────────────────────────────────────
id                      UUID PK
project_id              UUID FK→projects
builder_id              UUID FK→users
amount                  DECIMAL(15,2)   Amount builder claims to have transferred
utr_number              TEXT UNIQUE     Bank transfer reference — UNIQUE prevents duplicate submissions
screenshot_url          TEXT            Cloudinary URL of payment screenshot
status                  TEXT            'pending_verification'|'verified'|'rejected'
verified_by             UUID FK→users   Admin who verified
verified_at             TIMESTAMPTZ
rejection_reason        TEXT            Why rejected (if rejected)
created_at              TIMESTAMPTZ

WHY THIS TABLE EXISTS:
  DROITS doesn't use a payment gateway. Builders transfer money via NEFT/RTGS
  to DROITS's bank account. There's no automated verification. Admin must
  manually check the screenshot, match the UTR number with bank records,
  and then verify. This table tracks all these requests.
```

### Database Indexes (Performance)

```sql
-- These indexes ensure fast queries even with 100,000+ rows:

-- Users lookups (most frequent operation)
CREATE INDEX idx_users_clerk_id ON users(clerk_id);      -- Every API call
CREATE INDEX idx_users_role ON users(role);              -- Browse contractors

-- Project queries
CREATE INDEX idx_projects_builder_id ON projects(builder_id);    -- My projects
CREATE INDEX idx_projects_contractor_id ON projects(contractor_id); -- My work
CREATE INDEX idx_projects_status ON projects(status);    -- Filter by status
CREATE INDEX idx_projects_open ON projects(status, visibility)  -- Browse open
  WHERE status = 'open';                                 -- Partial index

-- Milestone lookups
CREATE INDEX idx_milestones_project_id ON milestones(project_id);
CREATE INDEX idx_milestones_sequence ON milestones(project_id, sequence_order);

-- Financial data
CREATE INDEX idx_transactions_project_id ON transactions(project_id);
CREATE INDEX idx_transactions_to_user ON transactions(to_user_id);
CREATE INDEX idx_transactions_created_at ON transactions(created_at DESC);

-- Notifications (polled every 30 seconds per user)
CREATE INDEX idx_notifications_user_unread ON notifications(user_id, is_read)
  WHERE deleted_at IS NULL;
```

---

## 9. Payment & Escrow Flow

### The Bank Transfer Flow (DROITS uses manual bank transfer, not payment gateway)

```
STEP 1: Builder initiates funding
  Builder selects project on /builder/payments#fund
  Enters amount to fund
  Platform shows DROITS's bank account details:
    Account: DROITS Private Limited — Escrow A/c
    Bank: HDFC Bank
    Account No: XXXXXXXXXXXX
    IFSC: HDFC0001234
    Reference: DROITS-[first 8 chars of project UUID]
                                    │
                                    ▼
STEP 2: Builder does NEFT/RTGS transfer
  Builder logs into their bank app/net banking
  Transfers the exact amount
  Notes the UTR number (bank reference)
                                    │
                                    ▼
STEP 3: Builder submits proof on DROITS
  POST /api/payments/fund-escrow-request
  Body: {
    project_id: "uuid",
    amount: 2450000,
    utr_number: "HDFC2026010800123456",
    screenshot_url: "https://res.cloudinary.com/..."
  }
  
  System checks: UTR not used before (UNIQUE constraint)
  Creates record: escrow_funding_requests (status: 'pending_verification')
  Notifies admin
                                    │
                                    ▼
STEP 4: Admin verifies (within 2 business hours)
  Admin sees request in /admin/escrow → Funding Requests tab
  Checks:
    □ Screenshot shows correct amount?
    □ Reference "DROITS-[project_id]" visible?
    □ Transfer marked as "Successful" (not pending)?
  
  Clicks "Verify & Activate Project"
  
  Backend:
    PUT /api/admin/escrow/:requestId/verify
    1. escrow_funding_requests.status = 'verified'
    2. projects.escrow_amount += request.amount
    3. projects.status = 'funded' (was 'open')
    4. INSERT transactions (type: 'escrow_deposit', status: 'completed')
    5. Notify builder: "✅ Escrow verified! Project is now active."
    6. Log to audit_log
                                    │
                                    ▼
STEP 5: Project is now FUNDED
  Escrow amount is locked in the record
  Project becomes visible for contractor browsing (if public)
  Status: FUNDED → contractors can be assigned
```

### Milestone Payment Calculation

```
Example: Milestone amount = ₹4,90,000
Contractor type: Individual (registered as sole proprietor)

GROSS AMOUNT:          ₹4,90,000.00   (100.00%)
                                │
           ┌────────────────────┼───────────────────────┐
           │                    │                        │
           ▼                    ▼                        ▼
    TDS (S.194C)         Platform Fee            Net to Contractor
    1% of gross          2.5% of gross          Gross - TDS - Fee
    = ₹4,900             = ₹12,250              = ₹4,72,850
    
    Deposited by DROITS     Credited to            Transferred to
    to Income Tax        DROITS Revenue            contractor's
    Department           Account                bank account
    (quarterly)
    
    Contractor gets Form 16A
    and claims TDS credit in ITR
```

---

## 10. Authentication & Role System

### How Clerk and Supabase Work Together

```
CLERK handles:                    SUPABASE handles:
  ✓ Password storage               ✓ User profile data
  ✓ JWT token generation           ✓ Projects, milestones
  ✓ Session management             ✓ Transactions, disputes
  ✓ OAuth (Google etc.)            ✓ All business logic data
  ✓ Email verification             ✓ Foreign key relationships
  ✓ MFA / 2FA
  ✓ publicMetadata: { role }

HOW THEY CONNECT:
  Clerk User ID: "user_2abc123..."  (string, from Clerk)
         │
         │ syncAndGetUser() is called on every API request
         │
         ▼
  Supabase users.clerk_id = "user_2abc123..."
  Supabase users.id = "550e8400-e29b..."  (UUID, used in all FK relationships)
```

### Role-Based Access Control

```
THREE ROLES, THREE DASHBOARDS:

BUILDER (role: 'builder'):
  ✓ Access: /builder/*
  ✗ Cannot access: /contractor/*, /admin/*
  ✓ Can: POST /api/projects, PUT /api/milestones/:id/approve
  ✗ Cannot: PUT /api/milestones/:id/submit (that's contractor's action)

CONTRACTOR (role: 'contractor'):
  ✓ Access: /contractor/*
  ✗ Cannot access: /builder/*, /admin/*
  ✓ Can: POST /api/projects/:id/apply, PUT /api/milestones/:id/submit
  ✗ Cannot: POST /api/projects (create projects — that's builder's job)

ADMIN (role: 'admin'):
  ✓ Access: /admin/*
  ✓ Can ALSO access: /builder/*, /contractor/* (for support purposes)
  ✓ Can: ALL /api/admin/* endpoints
  ✓ Can: Override milestone status, ban users, verify KYC, resolve disputes

NEW USER (no role set):
  → Redirected to /onboarding
  → Must choose Builder or Contractor
  → Role set via POST /api/auth/set-role
  → Stored in Clerk publicMetadata AND Supabase users.role

MIDDLEWARE ENFORCEMENT (frontend/middleware.ts):
  isAdminRoute  AND role !== 'admin'     → redirect to /
  isBuilderRoute AND role !== 'builder'  → redirect to /
  isContractorRoute AND role !== 'contractor' → redirect to /
  No role at all → redirect to /onboarding
```

---

## 11. API Reference

### Authentication Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/set-role` | Required | Set builder/contractor role on signup |
| GET | `/api/settings/profile` | Required | Get current user's full profile |
| PUT | `/api/settings/profile` | Required | Update profile fields |
| PUT | `/api/settings/bank` | Required + OTP | Update bank account for refunds |
| POST | `/api/auth/send-otp` | Required | Send OTP to registered phone |
| POST | `/api/auth/verify-otp` | Required | Verify OTP before sensitive actions |

### Project Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/projects/my` | Builder | List own projects with filters + pagination |
| POST | `/api/projects` | Builder | Create new project with milestones |
| GET | `/api/projects/:id` | Builder | Get single project detail |
| PUT | `/api/projects/:id/assign` | Builder | Assign contractor to project |
| PUT | `/api/projects/:id/notes` | Builder | Save private notes |
| GET | `/api/projects/public` | Contractor | Browse open projects |
| GET | `/api/projects/public/:id` | Contractor | View project details before applying |
| POST | `/api/projects/:id/apply` | Contractor | Submit application |

### Milestone Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/milestones/project/:projectId` | Any party | Get all milestones for a project |
| PUT | `/api/milestones/:id/submit` | Contractor | Submit proof of completion |
| PUT | `/api/milestones/:id/approve` | Builder | Approve and release payment |
| PUT | `/api/milestones/:id/reject` | Builder | Reject with reason |

### Payment Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/payments/escrow-summary` | Builder | Master escrow overview |
| GET | `/api/payments/projects-escrow` | Builder | Per-project escrow breakdown |
| GET | `/api/payments/transactions` | Builder/Contractor | Transaction history with filters |
| GET | `/api/payments/tds-summary` | Builder | TDS records by financial year |
| POST | `/api/payments/fund-escrow-request` | Builder | Submit bank transfer proof |
| GET | `/api/payments/project/:id/summary` | Any party | Payment summary for one project |

### Admin Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/admin/overview-stats` | Admin | Real-time platform statistics |
| GET | `/api/admin/activity-feed` | Admin | Live recent platform events |
| GET | `/api/admin/action-queue` | Admin | Urgent items needing attention |
| GET | `/api/admin/users` | Admin | All users with filters |
| PUT | `/api/admin/users/:id/ban` | Admin | Ban user with reason |
| PUT | `/api/admin/users/:id/unban` | Admin | Restore access |
| GET | `/api/admin/escrow/funding-requests` | Admin | Pending bank transfer verifications |
| PUT | `/api/admin/escrow/:id/verify` | Admin | Verify and activate project escrow |
| PUT | `/api/admin/escrow/:id/reject` | Admin | Reject funding request |
| GET | `/api/admin/disputes` | Admin | All disputes |
| PUT | `/api/admin/disputes/:id/resolve` | Admin | Admin resolution with decision |
| GET | `/api/admin/kyc` | Admin | KYC verification queue |
| PUT | `/api/admin/kyc/:id/verify` | Admin | Approve KYC document |
| PUT | `/api/admin/kyc/:id/reject` | Admin | Reject with reason |
| GET | `/api/admin/audit` | Admin | Complete audit log |
| POST | `/api/admin/notifications/broadcast` | Admin | Send notification to user groups |

---

## 12. Project Folder Structure

```
droits/
│
├── frontend/                          ← Next.js 14 Application
│   ├── app/
│   │   ├── (auth)/                    ← Clerk auth pages
│   │   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   │   └── sign-up/[[...sign-up]]/page.tsx
│   │   │
│   │   ├── onboarding/                ← Role selection page
│   │   │   └── page.tsx
│   │   │
│   │   ├── (dashboard)/               ← Builder dashboard (role-guarded)
│   │   │   ├── layout.tsx             ← Sidebar + header for builder
│   │   │   └── builder/
│   │   │       ├── page.tsx           ← Overview dashboard
│   │   │       ├── projects/
│   │   │       │   ├── page.tsx       ← My Projects list
│   │   │       │   ├── new/page.tsx   ← Create project (4-step form)
│   │   │       │   └── [id]/
│   │   │       │       └── page.tsx   ← Project detail (6 tabs)
│   │   │       ├── contractors/
│   │   │       │   ├── page.tsx       ← Browse contractors
│   │   │       │   └── [id]/page.tsx  ← Contractor profile
│   │   │       ├── payments/page.tsx  ← Payments & Escrow center
│   │   │       ├── disputes/
│   │   │       │   ├── page.tsx       ← Disputes list
│   │   │       │   └── [id]/page.tsx  ← Dispute thread
│   │   │       ├── notifications/page.tsx
│   │   │       ├── analytics/page.tsx
│   │   │       ├── invoices/page.tsx
│   │   │       ├── reviews/page.tsx
│   │   │       ├── settings/page.tsx
│   │   │       └── help/page.tsx
│   │   │
│   │   ├── (contractor)/              ← Contractor dashboard (role-guarded)
│   │   │   ├── layout.tsx
│   │   │   └── contractor/
│   │   │       ├── page.tsx           ← Overview
│   │   │       ├── browse/
│   │   │       │   ├── page.tsx       ← Browse open projects
│   │   │       │   └── [id]/page.tsx  ← Project detail + apply
│   │   │       ├── projects/page.tsx  ← My active projects
│   │   │       ├── milestones/
│   │   │       │   ├── page.tsx       ← Milestone tabs
│   │   │       │   └── submit/[id]/page.tsx ← Submit proof
│   │   │       ├── earnings/page.tsx  ← Earnings dashboard
│   │   │       ├── profile/page.tsx   ← KYC + public profile
│   │   │       ├── notifications/page.tsx
│   │   │       └── settings/page.tsx
│   │   │
│   │   ├── (admin)/                   ← Admin dashboard (admin-only)
│   │   │   ├── layout.tsx
│   │   │   └── admin/
│   │   │       ├── page.tsx           ← Overview with live feed
│   │   │       ├── users/
│   │   │       │   ├── page.tsx       ← User management table
│   │   │       │   └── [id]/page.tsx  ← User detail + actions
│   │   │       ├── projects/page.tsx  ← All projects
│   │   │       ├── escrow/page.tsx    ← Escrow + funding requests
│   │   │       ├── disputes/
│   │   │       │   ├── page.tsx
│   │   │       │   └── [id]/page.tsx  ← Full dispute resolution
│   │   │       ├── kyc/page.tsx       ← KYC verification queue
│   │   │       ├── tds/page.tsx       ← TDS management
│   │   │       ├── analytics/page.tsx
│   │   │       ├── notifications/page.tsx
│   │   │       ├── audit/page.tsx
│   │   │       └── settings/page.tsx
│   │   │
│   │   ├── layout.tsx                 ← Root layout (Clerk + Toaster)
│   │   └── page.tsx                   ← Landing page
│   │
│   ├── components/
│   │   ├── ui/
│   │   │   ├── Skeleton.tsx           ← Loading skeletons
│   │   │   ├── EmptyState.tsx         ← Consistent empty states
│   │   │   ├── LoadingButton.tsx      ← Button with auto loading state
│   │   │   ├── StatusBadge.tsx        ← Colored status pills
│   │   │   └── LogoImage.tsx          ← DROITS logo component
│   │   ├── landing/                   ← Landing page sections
│   │   ├── dashboard/                 ← Shared dashboard components
│   │   └── ErrorBoundary.tsx          ← Global error catching
│   │
│   ├── hooks/
│   │   ├── useBuilderSummary.ts
│   │   ├── useProjects.ts
│   │   ├── useContractors.ts
│   │   ├── useNotificationCounts.ts   ← Polls every 30s
│   │   └── ... (20+ custom hooks)
│   │
│   ├── lib/
│   │   ├── axios.ts                   ← Configured axios with auth interceptor
│   │   ├── format.ts                  ← formatINR, formatDate, getInitials...
│   │   ├── toast.ts                   ← showToast helper
│   │   └── gsap.ts                    ← GSAP + plugins registration
│   │
│   ├── public/
│   │   ├── droits-logo.svg               ← Main logo
│   │   ├── favicon.svg                ← Browser tab icon
│   │   └── og-image.png               ← Social sharing image
│   │
│   ├── middleware.ts                  ← Role-based route protection
│   ├── next.config.js                 ← Security headers, image domains
│   ├── tailwind.config.ts
│   └── .env.local                     ← Frontend environment variables
│
├── backend/                           ← Express.js API Server
│   ├── src/
│   │   ├── routes/
│   │   │   ├── auth.routes.ts
│   │   │   ├── project.routes.ts
│   │   │   ├── milestone.routes.ts
│   │   │   ├── payment.routes.ts
│   │   │   ├── contractor.routes.ts
│   │   │   ├── contractor-dashboard.routes.ts
│   │   │   ├── dispute.routes.ts
│   │   │   ├── notification.routes.ts
│   │   │   ├── analytics.routes.ts
│   │   │   ├── settings.routes.ts
│   │   │   ├── upload.routes.ts
│   │   │   ├── admin.routes.ts
│   │   │   └── utils.routes.ts
│   │   │
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts     ← requireAuth + syncAndGetUser
│   │   │   ├── admin.middleware.ts    ← requireAdmin role check
│   │   │   ├── validate.middleware.ts ← Zod body/query validation
│   │   │   ├── rateLimit.middleware.ts← Per-endpoint rate limits
│   │   │   └── upload.middleware.ts   ← Multer file upload config
│   │   │
│   │   ├── services/
│   │   │   ├── supabase.service.ts    ← Supabase client singleton
│   │   │   ├── user.service.ts        ← syncAndGetUser helper
│   │   │   ├── audit.service.ts       ← logAudit() helper
│   │   │   └── cloudinary.service.ts  ← File upload to Cloudinary
│   │   │
│   │   ├── validators/
│   │   │   ├── shared.ts              ← Reusable Zod schemas
│   │   │   ├── project.validator.ts
│   │   │   └── milestone.validator.ts
│   │   │
│   │   ├── utils/
│   │   │   └── logger.ts              ← Dev/prod aware logger
│   │   │
│   │   └── index.ts                   ← Express app entry point
│   │
│   ├── tsconfig.json
│   ├── package.json
│   └── .env                           ← Backend environment variables
│
└── README.md                          ← This file
```

---

## 13. Installation & Setup Guide

### Prerequisites

Before you begin, ensure you have the following installed:

```bash
# Check Node.js version (need 18+)
node --version
# Should show: v18.x.x or v20.x.x

# Check npm version
npm --version
# Should show: 9.x.x or 10.x.x

# If Node.js is not installed, download from: https://nodejs.org
# Recommended: Use nvm (Node Version Manager)
# Install nvm: https://github.com/nvm-sh/nvm
nvm install 20
nvm use 20
```

### External Services You Need to Set Up

You need accounts on these free platforms before running DROITS:

**1. Clerk (Authentication)**
```
1. Go to https://clerk.com
2. Click "Sign Up" → Create account
3. Click "Create Application"
4. Name it "DROITS"
5. Select sign-in methods: Email + Google (recommended)
6. Go to "API Keys" in left sidebar
7. Copy: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY
```

**2. Supabase (Database)**
```
1. Go to https://supabase.com
2. Click "Start your project" → Create account
3. Click "New Project"
4. Name: "droits-db", Password: [strong password], Region: Mumbai (ap-south-1)
5. Wait 2 minutes for project to start
6. Go to Settings → API
7. Copy: Project URL and service_role key (NOT anon key)
8. Go to SQL Editor and run all SQL from the Database Setup section below
```

**3. Cloudinary (File Storage)**
```
1. Go to https://cloudinary.com
2. Create free account
3. Go to Dashboard
4. Copy: Cloud Name, API Key, API Secret
```

### Step-by-Step Installation

```bash
# STEP 1: Clone or download the project
git clone https://github.com/your-username/droits.git
cd droits

# OR if you have the zip file:
unzip droits.zip
cd droits

# ─────────────────────────────────────────
# STEP 2: FRONTEND SETUP
# ─────────────────────────────────────────
cd frontend

# Install all dependencies
npm install

# This installs:
# - Next.js, React, TypeScript
# - Tailwind CSS
# - Clerk (auth)
# - GSAP (animations)
# - Recharts (charts)
# - Axios, React Hot Toast, Zustand, etc.

# Create environment file
cp .env.example .env.local

# Edit .env.local with your values:
nano .env.local
# OR use VS Code:
code .env.local

# ─────────────────────────────────────────
# STEP 3: BACKEND SETUP
# ─────────────────────────────────────────
cd ../backend

# Install all dependencies
npm install

# This installs:
# - Express.js, TypeScript, ts-node-dev
# - Clerk SDK for Node.js
# - Supabase JS Client
# - Multer, Cloudinary, Zod
# - Helmet, CORS, Morgan, rate-limit

# Create environment file
cp .env.example .env

# Edit .env with your values:
nano .env
# OR:
code .env

# ─────────────────────────────────────────
# STEP 4: DATABASE SETUP
# ─────────────────────────────────────────

# Go to Supabase → your project → SQL Editor
# Click "New Query"
# Run this SQL to create all tables:
```

### Database Setup SQL

Copy and run this in your Supabase SQL Editor:

```sql
-- Run this entire script in Supabase SQL Editor
-- Project: https://app.supabase.com → your project → SQL Editor

-- =============================================
-- USERS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT CHECK (role IN ('builder','contractor','admin')),
  phone TEXT,
  city TEXT,
  state TEXT,
  aadhaar_verified BOOLEAN DEFAULT false,
  gst_number TEXT,
  pan_number TEXT,
  pan_verified BOOLEAN DEFAULT false,
  profile_photo_url TEXT,
  rating DECIMAL(3,2) DEFAULT 0.00,
  total_reviews INTEGER DEFAULT 0,
  specializations TEXT[] DEFAULT '{}',
  bio TEXT,
  experience_level TEXT CHECK (experience_level IN ('junior','mid','senior','expert')),
  years_experience INTEGER DEFAULT 0,
  available_for_work BOOLEAN DEFAULT true,
  response_rate INTEGER DEFAULT 100,
  bocw_verified BOOLEAN DEFAULT false,
  insurance_verified BOOLEAN DEFAULT false,
  company_name TEXT,
  profile_completion INTEGER DEFAULT 0,
  bank_account_holder TEXT,
  bank_name TEXT,
  bank_account_masked TEXT,
  bank_ifsc TEXT,
  bank_account_type TEXT DEFAULT 'savings',
  is_active BOOLEAN DEFAULT true,
  ban_reason TEXT,
  banned_until TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- PROJECTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  builder_id UUID REFERENCES users(id),
  contractor_id UUID REFERENCES users(id),
  project_type TEXT CHECK (project_type IN ('residential','commercial','industrial','renovation')),
  city TEXT,
  state TEXT,
  pincode TEXT,
  site_address TEXT,
  total_amount DECIMAL(15,2) NOT NULL,
  escrow_amount DECIMAL(15,2) DEFAULT 0,
  status TEXT DEFAULT 'open' CHECK (status IN ('open','funded','in_progress','completed','disputed','cancelled')),
  start_date DATE,
  end_date DATE,
  requirements JSONB DEFAULT '{}',
  visibility TEXT DEFAULT 'public' CHECK (visibility IN ('public','private')),
  note_to_contractors TEXT,
  special_requirements TEXT,
  builder_notes TEXT,
  friendly_id SERIAL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- MILESTONES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  amount DECIMAL(15,2) NOT NULL,
  sequence_order INTEGER DEFAULT 1,
  deadline DATE,
  proof_url TEXT,
  proof_description TEXT,
  rejection_reason TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','submitted','approved','rejected','paid')),
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- TRANSACTIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  milestone_id UUID REFERENCES milestones(id),
  from_user_id UUID REFERENCES users(id),
  to_user_id UUID REFERENCES users(id),
  amount DECIMAL(15,2) NOT NULL,
  platform_fee DECIMAL(15,2) DEFAULT 0,
  net_amount DECIMAL(15,2) NOT NULL,
  tds_amount DECIMAL(15,2) DEFAULT 0,
  type TEXT NOT NULL CHECK (type IN ('escrow_deposit','milestone_release','refund','platform_fee')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  utr_number TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- DISPUTES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  milestone_id UUID REFERENCES milestones(id),
  raised_by UUID REFERENCES users(id),
  description TEXT NOT NULL,
  evidence_urls TEXT[] DEFAULT '{}',
  status TEXT DEFAULT 'open' CHECK (status IN ('open','under_review','resolved_builder','resolved_contractor','escalated','withdrawn')),
  resolution_notes TEXT,
  admin_notes TEXT,
  admin_decision TEXT CHECK (admin_decision IN ('release_to_contractor','refund_to_builder','split','pending')),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- DISPUTE RESPONSES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS dispute_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID REFERENCES disputes(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id),
  author_role TEXT NOT NULL CHECK (author_role IN ('builder','contractor','admin')),
  message TEXT NOT NULL,
  evidence_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- NOTIFICATIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('payment','milestone','dispute','system','review')),
  is_read BOOLEAN DEFAULT false,
  action_url TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- ESCROW FUNDING REQUESTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS escrow_funding_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  builder_id UUID REFERENCES users(id),
  amount DECIMAL(15,2) NOT NULL,
  utr_number TEXT NOT NULL,
  screenshot_url TEXT NOT NULL,
  status TEXT DEFAULT 'pending_verification' CHECK (status IN ('pending_verification','verified','rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(utr_number)
);

-- =============================================
-- KYC DOCUMENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS kyc_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('aadhaar','pan','gst','bocw','insurance')),
  file_url TEXT NOT NULL,
  expiry_date DATE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- CONTRACTOR APPLICATIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS contractor_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id UUID REFERENCES users(id),
  cover_message TEXT NOT NULL,
  can_meet_deadline BOOLEAN DEFAULT true,
  accepts_rates BOOLEAN DEFAULT true,
  proposed_end_date DATE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','withdrawn')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, contractor_id)
);

-- =============================================
-- CONTRACTOR INVITATIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS contractor_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id UUID REFERENCES users(id),
  builder_id UUID REFERENCES users(id),
  message TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','withdrawn')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, contractor_id, builder_id)
);

-- =============================================
-- REVIEWS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  reviewer_id UUID REFERENCES users(id),
  reviewee_id UUID REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, reviewer_id, reviewee_id)
);

-- =============================================
-- MESSAGES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id),
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- AUDIT LOG TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details JSONB DEFAULT '{}',
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- PLATFORM SETTINGS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS platform_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO platform_settings (key, value) VALUES
  ('maintenance_mode', 'false'),
  ('registration_enabled', 'true'),
  ('applications_enabled', 'true')
ON CONFLICT (key) DO NOTHING;

-- =============================================
-- OTP VERIFICATIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  otp_code TEXT NOT NULL,
  purpose TEXT NOT NULL,
  is_used BOOLEAN DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- NOTIFICATION PREFERENCES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) UNIQUE,
  preferences JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- MILESTONE PROOF FILES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS milestone_proof_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID REFERENCES milestones(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'image',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- PERFORMANCE INDEXES
-- =============================================
CREATE INDEX IF NOT EXISTS idx_users_clerk_id ON users(clerk_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_city ON users(city);
CREATE INDEX IF NOT EXISTS idx_projects_builder_id ON projects(builder_id);
CREATE INDEX IF NOT EXISTS idx_projects_contractor_id ON projects(contractor_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_milestones_project_id ON milestones(project_id);
CREATE INDEX IF NOT EXISTS idx_milestones_status ON milestones(status);
CREATE INDEX IF NOT EXISTS idx_transactions_project_id ON transactions(project_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_user ON transactions(to_user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(status);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_log(created_at DESC);
```

---

## 14. Running the Project

### Development Mode (Recommended for getting started)

Open **two terminal windows** (or tabs):

**Terminal 1 — Backend:**
```bash
cd droits/backend
npm run dev

# You should see:
# ✅ Environment variables validated
# ✅ Supabase connected
# 🚀 DROITS Backend running on port 5000
```

**Terminal 2 — Frontend:**
```bash
cd droits/frontend
npm run dev

# You should see:
# ▲ Next.js 14.x.x
# - Local: http://localhost:3000
# ✓ Ready in 2.3s
```

**Open your browser:** Go to `http://localhost:3000`

### First Run Setup

```
1. Visit http://localhost:3000
   → You'll be redirected to /sign-in (Clerk auth)

2. Click "Sign Up" and create an account
   → Verify your email

3. You'll land on /onboarding
   → Choose your role: Builder or Contractor

4. For admin access:
   → Go to Supabase → SQL Editor
   → Run: UPDATE users SET role = 'admin' WHERE email = 'your@email.com';
   → Sign out and sign back in
   → You'll be redirected to /admin

5. To test the full flow:
   → Create one Builder account
   → Create one Contractor account
   → Builder creates a project
   → Admin verifies (or use admin account)
   → Contractor applies
   → Builder assigns
   → Test milestone flow
```

### Useful Development Commands

```bash
# Frontend
cd frontend
npm run dev          # Start development server with hot reload
npm run build        # Build for production (catches TypeScript errors)
npm run start        # Start production build
npm run lint         # Check code quality

# Backend
cd backend
npm run dev          # Start with ts-node-dev (hot reload)
npm run build        # Compile TypeScript to JavaScript
npm run start        # Run compiled JavaScript (production)
npm run typecheck    # Check TypeScript types without building
```

---

## 15. Environment Variables Reference

### Frontend: `frontend/.env.local`

```env
# ──────────────────────────────────────────
# CLERK AUTHENTICATION
# ──────────────────────────────────────────
# Get from: clerk.com → Your App → API Keys
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxxxxxxxxxx
CLERK_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxxxxxx

# These URLs tell Clerk where to go after sign in/up
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/onboarding

# ──────────────────────────────────────────
# BACKEND API
# ──────────────────────────────────────────
# Development: http://localhost:5000
# Production: https://api.yourdomain.com
NEXT_PUBLIC_API_URL=http://localhost:5000

# ──────────────────────────────────────────
# RAZORPAY (for future payment integration)
# ──────────────────────────────────────────
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
```

### Backend: `backend/.env`

```env
# ──────────────────────────────────────────
# SERVER CONFIGURATION
# ──────────────────────────────────────────
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

# ──────────────────────────────────────────
# CLERK (same keys as frontend)
# ──────────────────────────────────────────
CLERK_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxxxxxx
CLERK_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxxxxxxxxxx

# ──────────────────────────────────────────
# SUPABASE DATABASE
# ──────────────────────────────────────────
# Get from: supabase.com → your project → Settings → API
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...  (public key, safe to expose)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...  (SECRET - never expose publicly)
# Always use SERVICE_ROLE_KEY in backend — it bypasses Row Level Security

# ──────────────────────────────────────────
# CLOUDINARY FILE STORAGE
# ──────────────────────────────────────────
# Get from: cloudinary.com → Dashboard
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxx

# ──────────────────────────────────────────
# DROITS ESCROW BANK ACCOUNT
# ──────────────────────────────────────────
# These are shown to builders when they fund escrow
ESCROW_BANK_NAME=HDFC Bank
ESCROW_ACCOUNT_NUMBER=50100123456789
ESCROW_IFSC=HDFC0001234
ESCROW_ACCOUNT_HOLDER=DROITS Private Limited

# ──────────────────────────────────────────
# PLATFORM CONFIGURATION
# ──────────────────────────────────────────
PLATFORM_FEE_PERCENTAGE=2.5
TDS_RATE_INDIVIDUAL=1
TDS_RATE_COMPANY=2

# ──────────────────────────────────────────
# SECURITY
# ──────────────────────────────────────────
# Random string for admin bootstrap endpoint (run only once)
ADMIN_BOOTSTRAP_SECRET=change_this_to_a_long_random_string_minimum_32_chars

# ──────────────────────────────────────────
# RAZORPAY (optional for now — manual bank transfer used)
# ──────────────────────────────────────────
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
```

---

## 16. Deployment Guide

### Frontend — Deploy to Vercel (Recommended)

```bash
# Option 1: Vercel CLI
npm install -g vercel
cd frontend
vercel

# Option 2: GitHub Integration (Easier)
1. Push your code to GitHub
2. Go to https://vercel.com
3. Click "New Project"
4. Import your GitHub repository
5. Set Root Directory to: frontend
6. Add Environment Variables (copy from .env.local)
7. Click Deploy

# After deployment:
# Update NEXT_PUBLIC_API_URL to your backend URL
# e.g., NEXT_PUBLIC_API_URL=https://droits-api.railway.app
```

### Backend — Deploy to Railway (Recommended)

```bash
# Option 1: Railway CLI
npm install -g @railway/cli
cd backend
railway login
railway init
railway up

# Option 2: GitHub Integration
1. Go to https://railway.app
2. Click "New Project" → "Deploy from GitHub"
3. Select your repository
4. Set Root Directory to: backend
5. Add all environment variables from backend/.env
6. Set Start Command: npm run start
7. Deploy

# After deployment:
# Copy the Railway URL (e.g., https://droits-api.railway.app)
# Update NEXT_PUBLIC_API_URL in Vercel environment variables
# Update FRONTEND_URL in Railway environment variables
```

### Production Checklist

```
Before going live, verify all of these:

ACCOUNTS & KEYS:
□ Switch Clerk from test keys to production keys
□ Update Clerk → Production instance settings
□ Set Clerk production domain (your actual domain)
□ Verify Cloudinary plan is sufficient
□ Confirm Supabase plan (free tier = 500MB storage, 2GB bandwidth)

ENVIRONMENT VARIABLES:
□ NODE_ENV=production in backend
□ FRONTEND_URL=https://youractualDomain.com in backend
□ NEXT_PUBLIC_API_URL=https://api.yourdomain.com in frontend
□ All secrets are long, random strings (not test values)

BANK ACCOUNT:
□ Open actual current account at a Scheduled Commercial Bank
□ Update ESCROW_BANK_NAME, ESCROW_ACCOUNT_NUMBER, ESCROW_IFSC in backend
□ Test a small ₹100 transfer yourself first

LEGAL:
□ Register company (Private Limited recommended)
□ Get GST registration
□ Get TAN (for TDS deposits)
□ Consult CA for TDS compliance setup
□ Publish Terms of Service and Privacy Policy

TESTING:
□ Create test builder account
□ Create test contractor account
□ Test complete flow end-to-end with real (small) money
□ Verify admin can see and verify the escrow request

MONITORING:
□ Set up error monitoring (Sentry free tier)
□ Enable Supabase backups
□ Test on mobile devices
```

---

## 17. User Flows — Step by Step

### Builder Complete Journey

```
DAY 1 — Getting Started:
  Sign up → Choose "Builder" → Profile setup
  → KYC: Submit Aadhaar + GST
  → Wait for admin KYC verification (24-48 hours)
  → "DROITS Verified Builder" badge appears on profile

DAY 2 — Post First Project:
  /builder/projects/new
  → Step 1: Project details (title, type, city, budget)
  → Step 2: Define 5 milestones with amounts adding to total budget
  → Step 3: Set contractor requirements (specialization, GST required etc.)
  → Step 4: Review and post project
  
  → Fund Escrow:
    /builder/payments → Fund Escrow tab
    → Transfer money via NEFT/RTGS
    → Upload screenshot + UTR number
    → Wait for admin verification

DAY 3 — Contractor Applications Come In:
  Receive notification: "[Contractor Name] applied to your project"
  Review contractor profiles and applications
  Select the best match
  Click "Assign Contractor"
  Contractor gets hired notification

WEEK 2-8 — Active Project:
  For each milestone:
    1. Receive notification: "Proof submitted for [Milestone]"
    2. Review photos/videos carefully
    3. If good: Click "Approve" → Confirm OTP → Payment released
    4. If issues: Click "Reject" with detailed reason
    
  If serious issue:
    Raise dispute with evidence
    Admin mediates and decides

PROJECT COMPLETION:
  All milestones paid → Project auto-marked COMPLETED
  Rate and review the contractor (1-5 stars)
  Download TDS certificates for tax filing
  View full payment history
```

### Contractor Complete Journey

```
DAY 1 — Getting Started:
  Sign up → Choose "Contractor" → Profile setup
  → Add specializations (Civil Engineering, Plumbing, etc.)
  → Write bio (shown to builders)
  → Upload KYC: Aadhaar, GST, BOCW license (optional but recommended)
  → Set availability toggle to ON

DAY 2 — Find Work:
  /contractor/browse
  → Browse open projects
  → Filter by: city, type, budget range
  → Click on interesting project → Read full details
  → Click "Apply" → Write cover message (min 100 words)
  → Submit application

WAITING PERIOD:
  If builder selects you:
    Receive: "🎉 You have been hired for [Project Name]!"
    Navigate to /contractor/projects → See new active project

ACTIVE PROJECT PHASE:
  For each milestone:
    1. Complete the actual construction work
    2. Take clear photos from multiple angles
    3. Record a walkthrough video (recommended)
    4. Go to /contractor/milestones → "Submit Proof"
    5. Upload photos/videos + write description
    6. Submit → Status becomes "SUBMITTED"
    
  After builder approves:
    Receive notification: "₹X has been released to your account ✅"
    Money deposited to your registered bank account
    TDS deducted by DROITS (you get Form 16A for ITR)

PROJECT COMPLETE:
  Rate and review the builder
  Earnings appear in /contractor/earnings
  Use payment history for accounting
```

---

## 18. Security Architecture

### What We Protect Against

```
THREAT 1: Unauthorized API access
  SOLUTION: Every endpoint has requireAuth middleware
  JWT token from Clerk verified on every request
  No valid token = 401 Unauthorized response

THREAT 2: User accessing another user's data
  SOLUTION: Ownership verification in every query
  e.g., WHERE builder_id = current_user_id
  Cannot get/modify projects belonging to others

THREAT 3: Contractor approving their own milestones
  SOLUTION: milestone approve endpoint checks
  project.builder_id === req.dbUser.id
  If contractor tries: 403 Forbidden

THREAT 4: Financial double-payment
  SOLUTION: Milestone status check before payment
  milestone.status must be 'submitted' to approve
  Once paid (status='paid'), cannot approve again
  Database constraint prevents duplicate transactions

THREAT 5: Duplicate escrow funding (same UTR used twice)
  SOLUTION: UNIQUE constraint on escrow_funding_requests.utr_number
  Database rejects any attempt to submit same UTR number twice

THREAT 6: Admin panel accessed by non-admin
  SOLUTION: requireAdmin middleware on all /api/admin/* routes
  Frontend middleware.ts blocks /admin/* routes for non-admins
  Double protection: both frontend and backend check role

THREAT 7: SQL injection
  SOLUTION: All queries use Supabase client's parameterized queries
  Never raw SQL string concatenation
  Zod validates all input before it reaches the database

THREAT 8: File upload attacks (malware, oversized files)
  SOLUTION: Multer validates file type and size
  Only allow: images (JPEG/PNG/WEBP), PDF, MP4
  Max file size enforced: 10MB for images, 100MB for video

THREAT 9: Brute force / API hammering
  SOLUTION: Rate limiting with express-rate-limit
  Auth endpoints: 5 requests per 10 minutes
  Payment endpoints: 20 requests per hour
  General API: 100 requests per 15 minutes

THREAT 10: Man-in-the-middle / eavesdropping
  SOLUTION: HTTPS enforced in production (Vercel/Railway auto-TLS)
  All API calls over encrypted HTTPS
  Sensitive data (bank account numbers) masked before storage
```

---

## 19. Legal & Compliance

### Why DROITS is Legal in India

DROITS operates legally under the following framework:

```
COMPANY STRUCTURE:
  Register as Private Limited Company under Companies Act 2013
  GST Registration (mandatory for service provider)
  TAN Registration (mandatory for TDS deduction)
  DPIIT Startup Recognition (for grants and tax benefits)

ESCROW LEGALITY:
  DROITS acts as a "bailee" under Section 148, Indian Contract Act 1872
  A bailee holds goods/money for another party under specific conditions
  This is the same legal structure used by:
  - RERA escrow accounts (70% of homebuyer funds)
  - M&A deal escrow accounts
  - Stock market settlement accounts
  DROITS does NOT need an NBFC license or Payment Aggregator license
  because a Scheduled Commercial Bank holds the actual funds
  (DROITS only provides the instruction layer)

TDS COMPLIANCE:
  Section 194C, Income Tax Act 1961
  DROITS deducts TDS at source on every milestone payment
  1% for individual/HUF contractors (with valid PAN)
  2% for company contractors (with valid PAN)
  20% if contractor has no PAN (strongly discouraged)
  DROITS deposits collected TDS to Income Tax Dept quarterly
  DROITS issues Form 16A to each contractor annually

DATA PROTECTION:
  Digital Personal Data Protection Act 2023 (DPDP Act)
  Aadhaar data: never stored raw — only verification status
  Bank account: only last 4 digits stored in plain text
  Full account encrypted using reversible encryption
  User can request data deletion after account closure

PLATFORM LIABILITY:
  Section 79, IT Act 2000 — Intermediary Safe Harbor
  DROITS is not liable for contractor performance or builder payment
  DROITS's liability is limited to: correct escrow management
  All user agreements include mandatory arbitration clause
```

---

## 20. Contributing

### How to Contribute

```bash
# 1. Fork the repository on GitHub

# 2. Clone your fork
git clone https://github.com/YOUR_USERNAME/droits.git
cd droits

# 3. Create a feature branch
git checkout -b feature/your-feature-name
# OR for bug fixes:
git checkout -b fix/bug-description

# 4. Make your changes following these guidelines:
#    - TypeScript for all new code
#    - Zod schema for any new API endpoint
#    - GSAP for any new animations
#    - Use formatINR() for all currency display
#    - Add null safety: (data || []).map(...)
#    - Log all admin actions to audit_log

# 5. Test your changes
cd frontend && npm run build   # Must pass
cd backend && npm run typecheck # Must pass

# 6. Commit with descriptive message
git add .
git commit -m "feat: add contractor rating graph to earnings page"
# Format: feat/fix/docs/refactor/test: description

# 7. Push and create Pull Request
git push origin feature/your-feature-name
# Go to GitHub → Create Pull Request
```

### Coding Standards

```
NAMING:
  Components:     PascalCase (ProjectCard.tsx)
  Hooks:          camelCase starting with 'use' (useProjects.ts)
  API endpoints:  kebab-case (/api/builder/action-items)
  Database tables: snake_case (contractor_applications)
  CSS variables:  kebab-case (--primary-color)

COMMENTS:
  Complex business logic: explain WHY not WHAT
  e.g., // Math.round() prevents floating-point errors with rupee amounts
  
CURRENCY:
  Never use floating point for money calculations
  Always use Math.round() after multiplication
  Always display with formatINR() — never .toFixed() directly

ERROR HANDLING:
  Every async function: try/catch
  Every API call in frontend: loading + error + success states
  Never show raw database errors to users
  Log errors on backend: logger.error('context', err)

SECURITY:
  Never trust client-side data — validate on backend
  Never expose service role key in frontend
  Never hardcode secrets — always use environment variables
```

---

## 21. License

```
MIT License

Copyright (c) 2026 DROITS Technologies Private Limited

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────────────┐
│                    DROITS QUICK REFERENCE                       │
├─────────────────────────────────────────────────────────────────┤
│  Frontend:  http://localhost:3000                               │
│  Backend:   http://localhost:5000                               │
│  Health:    http://localhost:5000/health                        │
├─────────────────────────────────────────────────────────────────┤
│  Builder Dashboard:     /builder                                │
│  Contractor Dashboard:  /contractor                             │
│  Admin Dashboard:       /admin                                  │
│  Onboarding:            /onboarding                             │
├─────────────────────────────────────────────────────────────────┤
│  Platform Fee:   2.5% per milestone payment                     │
│  TDS Individual: 1% (Section 194C)                              │
│  TDS Company:    2% (Section 194C)                              │
│  Min Project:    ₹1,00,000                                      │
│  Max Project:    ₹10,00,00,000                                  │
├─────────────────────────────────────────────────────────────────┤
│  Support:  droits2026@gmail.com                                 │
│  Docs:     https://docs.droits.in                               │
└─────────────────────────────────────────────────────────────────┘

---

*This README was last updated: March 2026*
*DROITS Platform Version: 1.0.0*
*Developed by DROITS Team*
 
  
 