# Graph Report - .  (2026-04-20)

## Corpus Check
- 172 files · ~163,172 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 601 nodes · 806 edges · 66 communities detected
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 40 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]
- [[_COMMUNITY_Community 20|Community 20]]
- [[_COMMUNITY_Community 21|Community 21]]
- [[_COMMUNITY_Community 22|Community 22]]
- [[_COMMUNITY_Community 23|Community 23]]
- [[_COMMUNITY_Community 24|Community 24]]
- [[_COMMUNITY_Community 25|Community 25]]
- [[_COMMUNITY_Community 26|Community 26]]
- [[_COMMUNITY_Community 27|Community 27]]
- [[_COMMUNITY_Community 28|Community 28]]
- [[_COMMUNITY_Community 29|Community 29]]
- [[_COMMUNITY_Community 30|Community 30]]
- [[_COMMUNITY_Community 31|Community 31]]
- [[_COMMUNITY_Community 32|Community 32]]
- [[_COMMUNITY_Community 33|Community 33]]
- [[_COMMUNITY_Community 34|Community 34]]
- [[_COMMUNITY_Community 35|Community 35]]
- [[_COMMUNITY_Community 36|Community 36]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 38|Community 38]]
- [[_COMMUNITY_Community 39|Community 39]]
- [[_COMMUNITY_Community 40|Community 40]]
- [[_COMMUNITY_Community 41|Community 41]]
- [[_COMMUNITY_Community 42|Community 42]]
- [[_COMMUNITY_Community 43|Community 43]]
- [[_COMMUNITY_Community 44|Community 44]]
- [[_COMMUNITY_Community 45|Community 45]]
- [[_COMMUNITY_Community 46|Community 46]]
- [[_COMMUNITY_Community 47|Community 47]]
- [[_COMMUNITY_Community 48|Community 48]]
- [[_COMMUNITY_Community 49|Community 49]]
- [[_COMMUNITY_Community 50|Community 50]]
- [[_COMMUNITY_Community 51|Community 51]]
- [[_COMMUNITY_Community 52|Community 52]]
- [[_COMMUNITY_Community 53|Community 53]]
- [[_COMMUNITY_Community 54|Community 54]]
- [[_COMMUNITY_Community 55|Community 55]]
- [[_COMMUNITY_Community 56|Community 56]]
- [[_COMMUNITY_Community 57|Community 57]]
- [[_COMMUNITY_Community 58|Community 58]]
- [[_COMMUNITY_Community 59|Community 59]]
- [[_COMMUNITY_Community 60|Community 60]]
- [[_COMMUNITY_Community 61|Community 61]]
- [[_COMMUNITY_Community 62|Community 62]]
- [[_COMMUNITY_Community 63|Community 63]]
- [[_COMMUNITY_Community 64|Community 64]]
- [[_COMMUNITY_Community 65|Community 65]]

## God Nodes (most connected - your core abstractions)
1. `authHeaders()` - 37 edges
2. `formatINR()` - 18 edges
3. `resolveApiBase()` - 17 edges
4. `GET()` - 14 edges
5. `authHeaders()` - 10 edges
6. `abbreviateAmount()` - 10 edges
7. `requireAdmin()` - 5 edges
8. `handleSubmit()` - 5 edges
9. `formatDate()` - 5 edges
10. `getErrorMessage()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `mapPlatformSettings()` --calls--> `GET()`  [INFERRED]
  backend/src/routes/adminRoutes.ts → frontend/app/api/auth/resolve-role/route.ts
- `fetchRelatedData()` --calls--> `GET()`  [INFERRED]
  frontend/app/(dashboard)/admin/users/[id]/page.tsx → frontend/app/api/auth/resolve-role/route.ts
- `requireAdmin()` --calls--> `syncAndGetUser()`  [INFERRED]
  backend/src/middleware/adminMiddleware.ts → backend/src/services/user.service.ts
- `requireAdmin()` --calls--> `logAdminAction()`  [INFERRED]
  backend/src/middleware/adminMiddleware.ts → backend/src/services/auditLogger.ts
- `formatINR()` --calls--> `abbreviateAmount()`  [INFERRED]
  frontend/components/tds/ContractorTDSTab.tsx → frontend/lib/format.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.0
Nodes (29): getAuth(), requireAuth(), getAuth(), requireAuth(), notifyMatchingContractors(), parseMinRating(), toNormalizedArray(), ensureBuilder() (+21 more)

### Community 1 - "Community 1"
Cohesion: 0.0
Nodes (2): Geist Font, Next.js

### Community 2 - "Community 2"
Cohesion: 0.0
Nodes (29): authHeaders(), closeDoc(), closeInviteModal(), confirmBankSave(), dismissNotification(), fetchOpenProjects(), formatMoney(), formatMonthYear() (+21 more)

### Community 3 - "Community 3"
Cohesion: 0.0
Nodes (19): BuilderProjectDetailsPage(), BuilderProjectsPage(), ContractorInvitationsPage(), daysUntil(), formatDate(), formatINR(), generateForm16A(), getBidDeadlineChip() (+11 more)

### Community 4 - "Community 4"
Cohesion: 0.0
Nodes (21): authHeaders(), clamp(), formatCurrency(), handleSendMessage(), handleToggleMessagePanel(), loadThread(), openProfileModal(), rankPosition() (+13 more)

### Community 5 - "Community 5"
Cohesion: 0.0
Nodes (18): getLegacyRoleFromRaw(), normalizeLegacyRole(), requireAdmin(), addHours(), applySharedFilters(), buildBucketSeries(), buildMonthBuckets(), fetchLegacy() (+10 more)

### Community 6 - "Community 6"
Cohesion: 0.0
Nodes (27): Admin Panel, Admin Role, Builder Dashboard, Builder Role, Clerk Authentication, Cloudinary Storage, Contractor Dashboard, Contractor Role (+19 more)

### Community 7 - "Community 7"
Cohesion: 0.0
Nodes (11): formatCurrency(), BuilderBidsTab(), formatCurrency(), toFinite(), formatINR(), if(), formatINR(), abbreviateAmount() (+3 more)

### Community 8 - "Community 8"
Cohesion: 0.0
Nodes (14): closeWithAnimation(), DisputeTimeline(), getHoursElapsed(), getRelativeTime(), getStatusAccent(), getStatusBadgeClass(), handleFileInput(), handleSubmit() (+6 more)

### Community 9 - "Community 9"
Cohesion: 0.0
Nodes (7): createMilestone(), dayDiff(), focusFirstError(), normalizeLoadedData(), todayISO(), validateStep1(), validateStep2()

### Community 10 - "Community 10"
Cohesion: 0.0
Nodes (5): fetchRelatedData(), formatAmount(), getRiskLevel(), handleAction(), isAdminRole()

### Community 11 - "Community 11"
Cohesion: 0.0
Nodes (4): FundEscrowTab(), onHashChange(), syncTabFromHash(), useProjectsEscrow()

### Community 12 - "Community 12"
Cohesion: 0.0
Nodes (6): getAuth(), isPlaceholderEnv(), normalizeEnv(), requireAuth(), shouldUseCloudinary(), uploadToCloudinary()

### Community 13 - "Community 13"
Cohesion: 0.0
Nodes (5): toggleTheme(), getThemeSnapshot(), handleScroll(), toggleTheme(), Toggle()

### Community 14 - "Community 14"
Cohesion: 0.0
Nodes (6): localApiCandidates(), normalizeBase(), resolveApiBase(), resolveApiCandidates(), withApiSuffix(), shouldRetryWithFallback()

### Community 15 - "Community 15"
Cohesion: 0.0
Nodes (5): fetchSettings(), handleChange(), handleNumberChange(), sanitizeSettings(), toSafeNumber()

### Community 16 - "Community 16"
Cohesion: 0.0
Nodes (0): 

### Community 17 - "Community 17"
Cohesion: 0.0
Nodes (0): 

### Community 18 - "Community 18"
Cohesion: 0.0
Nodes (0): 

### Community 19 - "Community 19"
Cohesion: 0.0
Nodes (2): fetchLandingStats(), resolveApiBase()

### Community 20 - "Community 20"
Cohesion: 0.0
Nodes (0): 

### Community 21 - "Community 21"
Cohesion: 0.0
Nodes (0): 

### Community 22 - "Community 22"
Cohesion: 0.0
Nodes (0): 

### Community 23 - "Community 23"
Cohesion: 0.0
Nodes (0): 

### Community 24 - "Community 24"
Cohesion: 0.0
Nodes (0): 

### Community 25 - "Community 25"
Cohesion: 0.0
Nodes (0): 

### Community 26 - "Community 26"
Cohesion: 0.0
Nodes (0): 

### Community 27 - "Community 27"
Cohesion: 0.0
Nodes (0): 

### Community 28 - "Community 28"
Cohesion: 0.0
Nodes (0): 

### Community 29 - "Community 29"
Cohesion: 0.0
Nodes (0): 

### Community 30 - "Community 30"
Cohesion: 0.0
Nodes (0): 

### Community 31 - "Community 31"
Cohesion: 0.0
Nodes (0): 

### Community 32 - "Community 32"
Cohesion: 0.0
Nodes (0): 

### Community 33 - "Community 33"
Cohesion: 0.0
Nodes (0): 

### Community 34 - "Community 34"
Cohesion: 0.0
Nodes (0): 

### Community 35 - "Community 35"
Cohesion: 0.0
Nodes (0): 

### Community 36 - "Community 36"
Cohesion: 0.0
Nodes (0): 

### Community 37 - "Community 37"
Cohesion: 0.0
Nodes (0): 

### Community 38 - "Community 38"
Cohesion: 0.0
Nodes (0): 

### Community 39 - "Community 39"
Cohesion: 0.0
Nodes (0): 

### Community 40 - "Community 40"
Cohesion: 0.0
Nodes (0): 

### Community 41 - "Community 41"
Cohesion: 0.0
Nodes (0): 

### Community 42 - "Community 42"
Cohesion: 0.0
Nodes (0): 

### Community 43 - "Community 43"
Cohesion: 0.0
Nodes (0): 

### Community 44 - "Community 44"
Cohesion: 0.0
Nodes (0): 

### Community 45 - "Community 45"
Cohesion: 0.0
Nodes (0): 

### Community 46 - "Community 46"
Cohesion: 0.0
Nodes (0): 

### Community 47 - "Community 47"
Cohesion: 0.0
Nodes (0): 

### Community 48 - "Community 48"
Cohesion: 0.0
Nodes (0): 

### Community 49 - "Community 49"
Cohesion: 0.0
Nodes (0): 

### Community 50 - "Community 50"
Cohesion: 0.0
Nodes (0): 

### Community 51 - "Community 51"
Cohesion: 0.0
Nodes (0): 

### Community 52 - "Community 52"
Cohesion: 0.0
Nodes (0): 

### Community 53 - "Community 53"
Cohesion: 0.0
Nodes (0): 

### Community 54 - "Community 54"
Cohesion: 0.0
Nodes (0): 

### Community 55 - "Community 55"
Cohesion: 0.0
Nodes (0): 

### Community 56 - "Community 56"
Cohesion: 0.0
Nodes (0): 

### Community 57 - "Community 57"
Cohesion: 0.0
Nodes (0): 

### Community 58 - "Community 58"
Cohesion: 0.0
Nodes (0): 

### Community 59 - "Community 59"
Cohesion: 0.0
Nodes (0): 

### Community 60 - "Community 60"
Cohesion: 0.0
Nodes (0): 

### Community 61 - "Community 61"
Cohesion: 0.0
Nodes (0): 

### Community 62 - "Community 62"
Cohesion: 0.0
Nodes (0): 

### Community 63 - "Community 63"
Cohesion: 0.0
Nodes (0): 

### Community 64 - "Community 64"
Cohesion: 0.0
Nodes (0): 

### Community 65 - "Community 65"
Cohesion: 0.0
Nodes (0): 

## Knowledge Gaps
- **Thin community `Community 20`** (2 nodes): `replaceInDir()`, `fix_gsap.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 21`** (2 nodes): `BuilderComingSoonPanel()`, `BuilderComingSoonPanel.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 22`** (2 nodes): `RealtimeCounter.tsx`, `RealtimeCounter()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 23`** (2 nodes): `HAQBadge.tsx`, `HAQBadge()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 24`** (2 nodes): `LongText.tsx`, `LongText()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 25`** (2 nodes): `RiskBadge.tsx`, `RiskBadge()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 26`** (2 nodes): `HeroSection.tsx`, `HeroSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 27`** (2 nodes): `FeaturesGridSection()`, `FeaturesGridSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 28`** (2 nodes): `PricingSection.tsx`, `PricingSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 29`** (2 nodes): `TrustStatsSection.tsx`, `TrustStatsSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 30`** (2 nodes): `HowItWorksSection.tsx`, `HowItWorksSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 31`** (2 nodes): `toggleAccordion()`, `FaqSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 32`** (2 nodes): `Footer()`, `Footer.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 33`** (2 nodes): `page.tsx`, `Home()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 34`** (2 nodes): `template.tsx`, `Template()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 35`** (2 nodes): `providers.tsx`, `Providers()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 36`** (2 nodes): `page.tsx`, `ContractorTDSPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 37`** (2 nodes): `page.tsx`, `AdminIndexPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 38`** (2 nodes): `page.tsx`, `AuthRedirectPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 39`** (2 nodes): `page.tsx`, `EscrowMechanismPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 40`** (2 nodes): `page.tsx`, `DisputeResolutionPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 41`** (2 nodes): `page.tsx`, `KYCRequirementsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 42`** (2 nodes): `page.tsx`, `ContractorsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 43`** (2 nodes): `page.tsx`, `unSubscribe()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 44`** (2 nodes): `page.tsx`, `SuccessStoriesPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 45`** (2 nodes): `page.tsx`, `BuilderGuidelinesPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 46`** (2 nodes): `page.tsx`, `ProPlansPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 47`** (2 nodes): `page.tsx`, `ProjectsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 48`** (2 nodes): `page.tsx`, `PaymentSchedulePage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 49`** (1 nodes): `index.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 50`** (1 nodes): `supabase.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 51`** (1 nodes): `supabase.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 52`** (1 nodes): `userRoutes.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 53`** (1 nodes): `webhookRoutes.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 54`** (1 nodes): `next-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 55`** (1 nodes): `next.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 56`** (1 nodes): `postcss.config.mjs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 57`** (1 nodes): `ConfirmModal.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 58`** (1 nodes): `AdminActionModal.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 59`** (1 nodes): `ProblemSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 60`** (1 nodes): `TestimonialsSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 61`** (1 nodes): `BrandLogo.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 62`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 63`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 64`** (1 nodes): `gsap.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 65`** (1 nodes): `dashboardStore.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.