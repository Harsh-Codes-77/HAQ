# Droits - Construction Escrow Platform for India

Droits is a full-stack escrow platform for construction workflows. It helps builders and contractors collaborate with milestone-based payments, role-aware dashboards, KYC flows, dispute handling, and admin supervision.

Live URL: https://www.droits.in

The repository contains:
- A Next.js frontend for onboarding, dashboards, and role-based experiences.
- An Express + TypeScript backend for business logic, APIs, and integrations.
- Supabase SQL files for schema creation and incremental migrations.

## Table of Contents

- [What Droits Solves](#what-droits-solves)
- [Core Features](#core-features)
- [Tech Stack (With Purpose)](#tech-stack-with-purpose)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Fork and Clone](#fork-and-clone)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Database Setup (Supabase)](#database-setup-supabase)
- [Run Locally](#run-locally)
- [API Route Groups](#api-route-groups)
- [Auth and Role Flow](#auth-and-role-flow)
- [Uploads and External Services](#uploads-and-external-services)
- [Deployment Notes](#deployment-notes)
- [Contributing](#contributing)
- [Available Scripts](#available-scripts)
- [Troubleshooting](#troubleshooting)

## What Droits Solves

In construction projects, payment trust is often the hardest part. Droits addresses this with:
- Escrow-style project funding requests.
- Milestone submission and controlled release flows.
- Role separation across builder, contractor, and admin operations.
- Audit-oriented admin actions and dispute workflows.

## Core Features

- Secure onboarding with Clerk authentication and role-aware redirects.
- Builder dashboard for projects, milestones, escrow, and analytics.
- Contractor dashboard for profile, invitations, milestones, and disputes.
- Admin workspace for compliance, review, settings, and oversight.
- KYC document uploads and verification states.
- Notification system for payment, dispute, and workflow events.
- Upload endpoints for payment proof, milestone proof, avatar, and KYC files.
- IFSC lookup utility and bank detail management.

## Tech Stack (With Purpose)

### Frontend

| Technology | Purpose in this project |
| --- | --- |
| Next.js 16 (App Router) | Routing, layouts, server routes, and app shell for all user roles. |
| React 19 + TypeScript | Type-safe, component-based UI and interaction logic. |
| Tailwind CSS 4 | Rapid, consistent styling for dashboard and landing experiences. |
| GSAP + @gsap/react | Page and section animation for landing and dashboard interactions. |
| Clerk (Next.js SDK) | Authentication, session handling, and identity metadata integration. |
| Axios | Frontend-to-backend API requests for dashboard data and actions. |
| Zustand | Lightweight client state for shared dashboard behavior. |
| Recharts | Charts for escrow, cashflow, and analytics views. |
| react-hot-toast | User feedback for async actions and status events. |
| lucide-react | Icon system across UI components. |

### Backend

| Technology | Purpose in this project |
| --- | --- |
| Node.js + Express 5 | REST API server and route orchestration. |
| TypeScript + tsx | Typed backend code with fast development watch mode. |
| Supabase JS | Database reads/writes against Supabase Postgres. |
| Clerk SDK + Svix | User sync via webhooks and metadata-aware role handling. |
| Multer | Multipart file handling for uploads. |
| Cloudinary | Media hosting for proofs, avatars, and KYC docs (with fallback logic if disabled). |
| Resend | Transactional emails (welcome, login alerts, custom OTP email). |
| Helmet + CORS + express-rate-limit | Basic API hardening and request safety. |
| Zod | Payload validation in selected route flows. |

### Database and Infrastructure

| Technology | Purpose in this project |
| --- | --- |
| Supabase (Postgres) | Core relational data model: users, projects, milestones, transactions, disputes, notifications, admin data. |
| SQL migrations in repo | Reproducible setup for schema and feature-specific tables. |
| Razorpay IFSC API | Bank IFSC lookup utility endpoint (used in settings flow). |

## Repository Structure

```text
Droits/
	README.md
	.gitignore
	supabase_schema.sql
	contractor_dashboard_migration.sql
	backend
		tsconfig.json
		package-lock.json
		dev.log
		src
			middleware
				adminMiddleware.ts
			index.js.map
			services
				user.service.ts
				supabase.d.ts.map
				emailService.ts
				supabase.js
				audit.service.ts
				supabase.d.ts
				auditLogger.ts
				supabase.ts
				supabase.js.map
				supabase.service.ts
			validators
			index.ts
			index.d.ts.map
			controllers
			index.d.ts
			index.js
			routes
				notification.routes.ts
				upload.routes.ts
				analytics.routes.ts
				userRoutes.ts
				adminRoutes.ts
				landing.routes.ts
				webhookRoutes.js.map
				userRoutes.d.ts
				userRoutes.d.ts.map
				userRoutes.js.map
				webhookRoutes.d.ts
				settings.routes.ts
				webhookRoutes.js
				webhookRoutes.ts
				builderRoutes.ts
				milestone.routes.ts
				payment.routes.ts
				userRoutes.js
				webhookRoutes.d.ts.map
				contractor.routes.ts
				contractor-dashboard.routes.ts
				dispute.routes.ts
				project.routes.ts
		.env.example
		.env
		package.json
	frontend
		next-env.d.ts
		tsconfig.json
		fix_gsap.js
		package-lock.json
		components
			dashboard
				BuilderComingSoonPanel.tsx
			ui
				RealtimeCounter.tsx
				ConfirmModal.tsx
				HAQBadge.tsx
				ExportButton.tsx
				LongText.tsx
				AdminActionModal.tsx
				AdminGuard.tsx
				RiskBadge.tsx
			landing
				HeroSection.tsx
				ProblemSection.tsx
				TestimonialsSection.tsx
				FeaturesGridSection.tsx
				PricingSection.tsx
				TrustStatsSection.tsx
				HowItWorksSection.tsx
				FaqSection.tsx
			shared
				BrandLogo.tsx
				Footer.tsx
				Navbar.tsx
		app
			(dashboard)
				contractor
					tds
						page.tsx
					page.tsx
					settings
						page.tsx
					browse
						page.tsx
						[projectId]
							page.tsx
					notifications
						page.tsx
					profile
						page.tsx
					active-projects
						page.tsx
					earnings
						page.tsx
					milestones
						page.tsx
						submit
							[milestoneId]
								page.tsx
					projects
						page.tsx
					disputes
						page.tsx
						[id]
							page.tsx
				admin
					tds
						page.tsx
					page.tsx
					overview
						page.tsx
					settings
						page.tsx
					users
						page.tsx
						[id]
							page.tsx
					notifications
						page.tsx
					audit
						page.tsx
					kyc
						page.tsx
					analytics
						page.tsx
					escrow
						page.tsx
					projects
						page.tsx
						[id]
							page.tsx
					disputes
						page.tsx
						[id]
							page.tsx
				builder
					page.tsx
					settings
						page.tsx
					notifications
						page.tsx
					contractors
						page.tsx
						[contractorId]
							page.tsx
					payments
						page.tsx
					projects
						new
							page.tsx
						page.tsx
						[id]
							page.tsx
					disputes
						page.tsx
						[id]
							page.tsx
				layout.tsx
			page.tsx
			auth-redirect
				page.tsx
			escrow-mechanism
				page.tsx
			(auth)
				sign-in
					[[...sign-in]]
						page.tsx
				sign-up
					[[...sign-up]]
						page.tsx
			api
				auth
					resolve-role
						route.ts
			dispute-resolution
				page.tsx
			onboarding
				page.tsx
			kyc
				page.tsx
			contractors
				page.tsx
			unsubscribe
				page.tsx
			success-stories
				page.tsx
			template.tsx
			builder
				guidelines
					page.tsx
			landing
				page.tsx
			globals.css
			icon.svg
			pro-plans
				page.tsx
			layout.tsx
			projects
				page.tsx
			payment-schedule
				page.tsx
			providers.tsx
		hooks
			useTdsSummary.ts
			useTransactions.ts
			useMonthlyCashflow.ts
			useBrowseProjects.ts
			useEscrowSummary.ts
			useContractorMilestones.ts
			useContractors.ts
			useContractorInvitations.ts
			useContractorActionItems.ts
			useActionItems.ts
			useContractorSummary.ts
			useNotificationCounts.ts
			useNotifications.ts
			useDisputes.ts
			useSettings.ts
			useBuilderSummary.ts
			useProjectsEscrow.ts
			useAdminSidebarCounts.ts
			useContractorProjects.ts
			useDisputeCounts.ts
			useRecentProjects.ts
			useContractorProfile.ts
			useContractorEarnings.ts
		tsconfig.tsbuildinfo
		.env.example
		lib
			gsap.ts
			api.ts
			dashboardStore.ts
			landingStats.ts
			format.ts
		middleware.ts
		next.config.ts
		.env.local
		public
			globe.svg
			next.svg
			file.svg
			window.svg
			vercel.svg
		.gitignore
		eslint.config.mjs
		README.md
		postcss.config.mjs
		package.json
```

## Prerequisites

- Node.js 20+ (recommended).
- npm 10+.
- A Supabase project.
- A Clerk application.
- Optional but recommended for full functionality:
  - Cloudinary (file storage)
  - Resend (emails)

## Fork and Clone

### 1. Fork on GitHub

Click the Fork button on the repository page to create your own copy.

### 2. Clone your fork

```bash
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-folder>
```

### 3. Add original repository as upstream (recommended)

```bash
git remote add upstream https://github.com/<upstream-owner>/<repo-name>.git
git remote -v
```

## Installation

Install dependencies in both apps:

```bash
# from repo root
cd frontend && npm install
cd ../backend && npm install
```

## Environment Variables

Create local env files:

```bash
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env
```

### Frontend variables

| Variable | Required | Purpose |
| --- | --- | --- |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Yes | Public Clerk key for frontend auth widgets and session state. |
| CLERK_SECRET_KEY | Yes | Used by server-side Clerk helpers in Next route handlers. |
| NEXT_PUBLIC_CLERK_SIGN_IN_URL | Yes | Sign-in route path. |
| NEXT_PUBLIC_CLERK_SIGN_UP_URL | Yes | Sign-up route path. |
| NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL | Yes | Post login redirect target. |
| NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL | Yes | Post signup redirect target. |
| NEXT_PUBLIC_API_URL | Conditional | Backend base URL when API is hosted on another origin. If omitted, frontend falls back to same-origin /api. |
| NEXT_PUBLIC_RAZORPAY_KEY_ID | Optional | Kept for payment UI/config compatibility. |
| NEXT_PUBLIC_FORCE_DUMMY_DATA | Optional | Controls dummy-data usage in selected screens. |
| NEXT_PUBLIC_ESCROW_BANK | Optional | Display bank metadata in builder payment view. |
| NEXT_PUBLIC_ESCROW_ACCOUNT | Optional | Display account metadata in builder payment view. |
| NEXT_PUBLIC_ESCROW_IFSC | Optional | Display IFSC metadata in builder payment view. |
| API_URL | Optional | Server-side fallback base URL used by role resolve route. |

### Backend variables

| Variable | Required | Purpose |
| --- | --- | --- |
| PORT | Optional | API port (default 5000). |
| NODE_ENV | Optional | Environment mode (development or production). |
| CORS_ORIGINS | Recommended | Comma-separated allowed frontend origins for CORS. |
| FRONTEND_URL | Optional | Backward-compatible single-origin CORS fallback. |
| CLERK_SECRET_KEY | Yes | Clerk server SDK operations (users metadata, profile operations). |
| CLERK_PUBLISHABLE_KEY | Optional | Kept in env example for integration parity. |
| CLERK_WEBHOOK_SECRET | Yes (if webhook route is enabled) | Verifies Clerk webhook signatures. |
| SUPABASE_URL | Yes | Supabase project URL. |
| SUPABASE_SERVICE_ROLE_KEY | Strongly recommended | Required for privileged writes when RLS is active. |
| SUPABASE_ANON_KEY | Conditional fallback | Used only when service role key is not present. |
| CLOUDINARY_CLOUD_NAME | Optional | File upload hosting (payment proofs, avatars, KYC docs). |
| CLOUDINARY_API_KEY | Optional | Cloudinary API credential. |
| CLOUDINARY_API_SECRET | Optional | Cloudinary API credential. |
| RESEND_API_KEY | Optional | Enables transactional email sending. |
| NEXT_PUBLIC_APP_URL | Optional | Base URL for links inside emails. |
| ADMIN_BOOTSTRAP_SECRET | Optional | Secret-gated first admin bootstrap endpoint mode. |
| ADMIN_BOOTSTRAP_KEY | Optional | Guard key for admin bootstrap in locked environments. |
| RAZORPAY_KEY_ID | Optional | Present in example for future/extended payment integration. |
| RAZORPAY_KEY_SECRET | Optional | Present in example for future/extended payment integration. |
| PLATFORM_FEE_PERCENTAGE | Optional | Legacy/example value. Live settings are primarily sourced from DB platform_settings. |
| TDS_RATE_INDIVIDUAL | Optional | Legacy/example value. Live settings are primarily sourced from DB platform_settings. |
| TDS_RATE_COMPANY | Optional | Legacy/example value. Live settings are primarily sourced from DB platform_settings. |

## Database Setup (Supabase)

Run SQL in this order using Supabase SQL Editor:

1. `supabase_schema.sql`
2. `contractor_dashboard_migration.sql`

This creates and/or updates core tables such as:
- users, projects, milestones, transactions
- disputes, notifications, reviews
- admin_users, audit_log, platform_settings
- contractor_invitations, escrow_funding_requests
- contractor_applications, kyc_documents, milestone_proof_files

## Run Locally

Open two terminals from repo root.

### Terminal 1: backend

```bash
cd backend
npm run dev
```

Backend runs on: http://localhost:5000

### Terminal 2: frontend

```bash
cd frontend
npm run dev
```

Frontend runs on: http://localhost:3000

Health check endpoint:

```text
GET http://localhost:5000/api/health
```

## API Route Groups

The backend mounts route groups under /api:

- /api/webhooks
- /api/users
- /api/admin
- /api/projects, /api/milestones, /api/payments, /api/landing
- /api/disputes
- /api/notifications
- /api/settings
- /api/utils
- /api/uploads
- /api/analytics
- /api/contractor

## Auth and Role Flow

- Clerk handles authentication.
- Clerk webhook syncs users into Supabase.
- Frontend middleware protects role-specific routes.
- Role fallback endpoint at /api/auth/resolve-role resolves role from session claims, Clerk metadata, and backend /users/me.
- Many backend routes currently expect Authorization: Bearer <clerk_user_id> format in development mode.

## Uploads and External Services

- Upload endpoints support payment proof, avatar, generic proof, and KYC documents.
- If Cloudinary credentials are absent or placeholder values are used, upload routes return stub URLs for development continuity.
- Webhook route /api/webhooks/clerk uses raw body verification and requires CLERK_WEBHOOK_SECRET.
- Email service uses Resend when RESEND_API_KEY is configured.

## Deployment Notes

Before deploying:

1. Set frontend NEXT_PUBLIC_API_URL to your backend domain if frontend and backend are on different origins.
2. Set backend CORS_ORIGINS to all allowed frontend origins (comma-separated).
3. Configure Clerk webhook to point to /api/webhooks/clerk with CLERK_WEBHOOK_SECRET on server.
4. Use SUPABASE_SERVICE_ROLE_KEY for backend writes in production.
5. Provide Cloudinary and Resend keys if you want real uploads/emails instead of development fallbacks.

## Contributing

1. Fork the repository.
2. Create a feature branch:

	```bash
	git checkout -b feat/your-feature-name
	```

3. Commit your changes:

	```bash
	git add .
	git commit -m "feat: add your feature"
	```

4. Push to your fork:

	```bash
	git push origin feat/your-feature-name
	```

5. Open a Pull Request against the main repository.

## Available Scripts

### frontend/package.json

- npm run dev: start Next.js development server
- npm run build: production build
- npm run start: run production build
- npm run lint: run ESLint

### backend/package.json

- npm run dev: start Express API in watch mode via tsx
- npm run test: placeholder test script (currently not implemented)

## Troubleshooting

### CORS errors in browser

- Verify backend CORS_ORIGINS contains your frontend origin.
- Ensure NEXT_PUBLIC_API_URL points to the correct backend when using split domains.

### Users stuck in role redirect loops

- Confirm user role exists in Clerk metadata and Supabase users table.
- Verify /api/auth/resolve-role can reach backend /users/me endpoint.

### Uploads return placeholder URLs

- This usually means Cloudinary env values are missing or still placeholders.

### Webhook signature failures

- Confirm CLERK_WEBHOOK_SECRET matches the secret configured in Clerk dashboard.

