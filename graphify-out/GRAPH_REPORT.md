# Graph Report - .  (2026-04-20)

## Corpus Check
- 174 files · ~201,732 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 614 nodes · 746 edges · 93 communities detected
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 46 edges (avg confidence: 0.75)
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
- [[_COMMUNITY_Community 66|Community 66]]
- [[_COMMUNITY_Community 67|Community 67]]
- [[_COMMUNITY_Community 68|Community 68]]
- [[_COMMUNITY_Community 69|Community 69]]
- [[_COMMUNITY_Community 70|Community 70]]
- [[_COMMUNITY_Community 71|Community 71]]
- [[_COMMUNITY_Community 72|Community 72]]
- [[_COMMUNITY_Community 73|Community 73]]
- [[_COMMUNITY_Community 74|Community 74]]
- [[_COMMUNITY_Community 75|Community 75]]
- [[_COMMUNITY_Community 76|Community 76]]
- [[_COMMUNITY_Community 77|Community 77]]
- [[_COMMUNITY_Community 78|Community 78]]
- [[_COMMUNITY_Community 79|Community 79]]
- [[_COMMUNITY_Community 80|Community 80]]
- [[_COMMUNITY_Community 81|Community 81]]
- [[_COMMUNITY_Community 82|Community 82]]
- [[_COMMUNITY_Community 83|Community 83]]
- [[_COMMUNITY_Community 84|Community 84]]
- [[_COMMUNITY_Community 85|Community 85]]
- [[_COMMUNITY_Community 86|Community 86]]
- [[_COMMUNITY_Community 87|Community 87]]
- [[_COMMUNITY_Community 88|Community 88]]
- [[_COMMUNITY_Community 89|Community 89]]
- [[_COMMUNITY_Community 90|Community 90]]
- [[_COMMUNITY_Community 91|Community 91]]
- [[_COMMUNITY_Community 92|Community 92]]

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
- `formatCurrency()` --calls--> `abbreviateAmount()`  [INFERRED]
  frontend/components/bidding/BidSubmissionForm.tsx → frontend/lib/format.ts
- `fetchRelatedData()` --calls--> `GET()`  [INFERRED]
  frontend/app/(dashboard)/admin/users/[id]/page.tsx → frontend/app/api/auth/resolve-role/route.ts
- `requireAdmin()` --calls--> `syncAndGetUser()`  [INFERRED]
  backend/src/middleware/adminMiddleware.ts → backend/src/services/user.service.ts
- `requireAdmin()` --calls--> `logAdminAction()`  [INFERRED]
  backend/src/middleware/adminMiddleware.ts → backend/src/services/auditLogger.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.0
Nodes (25): getAuth(), requireAuth(), notifyMatchingContractors(), parseMinRating(), toNormalizedArray(), ensureBuilder(), getAuth(), requireAuth() (+17 more)

### Community 1 - "Community 1"
Cohesion: 0.0
Nodes (29): authHeaders(), closeDoc(), closeInviteModal(), confirmBankSave(), dismissNotification(), fetchOpenProjects(), formatMoney(), formatMonthYear() (+21 more)

### Community 2 - "Community 2"
Cohesion: 0.0
Nodes (19): BuilderProjectDetailsPage(), BuilderProjectsPage(), ContractorInvitationsPage(), daysUntil(), formatDate(), formatINR(), generateForm16A(), getBidDeadlineChip() (+11 more)

### Community 3 - "Community 3"
Cohesion: 0.0
Nodes (15): BuilderBidsTab(), formatCurrency(), toFinite(), formatINR(), if(), formatINR(), abbreviateAmount(), formatCurrency() (+7 more)

### Community 4 - "Community 4"
Cohesion: 0.0
Nodes (22): authHeaders(), clamp(), formatCurrency(), handleSendMessage(), handleToggleMessagePanel(), loadThread(), openProfileModal(), rankPosition() (+14 more)

### Community 5 - "Community 5"
Cohesion: 0.0
Nodes (34): Admin Panel, Admin Role, Builder Dashboard, Builder Role, Clerk Authentication, Cloudinary Storage, Contractor Dashboard, Contractor Role (+26 more)

### Community 6 - "Community 6"
Cohesion: 0.0
Nodes (18): getLegacyRoleFromRaw(), normalizeLegacyRole(), requireAdmin(), addHours(), applySharedFilters(), buildBucketSeries(), buildMonthBuckets(), fetchLegacy() (+10 more)

### Community 7 - "Community 7"
Cohesion: 0.0
Nodes (14): closeWithAnimation(), DisputeTimeline(), getHoursElapsed(), getRelativeTime(), getStatusAccent(), getStatusBadgeClass(), handleFileInput(), handleSubmit() (+6 more)

### Community 8 - "Community 8"
Cohesion: 0.0
Nodes (7): createMilestone(), dayDiff(), focusFirstError(), normalizeLoadedData(), todayISO(), validateStep1(), validateStep2()

### Community 9 - "Community 9"
Cohesion: 0.0
Nodes (4): FundEscrowTab(), onHashChange(), syncTabFromHash(), useProjectsEscrow()

### Community 10 - "Community 10"
Cohesion: 0.0
Nodes (6): getAuth(), isPlaceholderEnv(), normalizeEnv(), requireAuth(), shouldUseCloudinary(), uploadToCloudinary()

### Community 11 - "Community 11"
Cohesion: 0.0
Nodes (5): toggleTheme(), getThemeSnapshot(), handleScroll(), toggleTheme(), Toggle()

### Community 12 - "Community 12"
Cohesion: 0.0
Nodes (4): getAuth(), requireAuth(), getAvailableFYs(), getFinancialYear()

### Community 13 - "Community 13"
Cohesion: 0.0
Nodes (6): localApiCandidates(), normalizeBase(), resolveApiBase(), resolveApiCandidates(), withApiSuffix(), shouldRetryWithFallback()

### Community 14 - "Community 14"
Cohesion: 0.0
Nodes (5): fetchSettings(), handleChange(), handleNumberChange(), sanitizeSettings(), toSafeNumber()

### Community 15 - "Community 15"
Cohesion: 0.0
Nodes (0): 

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
Nodes (0): 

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
Nodes (2): fetchLandingStats(), resolveApiBase()

### Community 35 - "Community 35"
Cohesion: 0.0
Nodes (1): requireAdmin()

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

### Community 66 - "Community 66"
Cohesion: 0.0
Nodes (0): 

### Community 67 - "Community 67"
Cohesion: 0.0
Nodes (0): 

### Community 68 - "Community 68"
Cohesion: 0.0
Nodes (0): 

### Community 69 - "Community 69"
Cohesion: 0.0
Nodes (0): 

### Community 70 - "Community 70"
Cohesion: 0.0
Nodes (0): 

### Community 71 - "Community 71"
Cohesion: 0.0
Nodes (0): 

### Community 72 - "Community 72"
Cohesion: 0.0
Nodes (0): 

### Community 73 - "Community 73"
Cohesion: 0.0
Nodes (0): 

### Community 74 - "Community 74"
Cohesion: 0.0
Nodes (0): 

### Community 75 - "Community 75"
Cohesion: 0.0
Nodes (0): 

### Community 76 - "Community 76"
Cohesion: 0.0
Nodes (0): 

### Community 77 - "Community 77"
Cohesion: 0.0
Nodes (0): 

### Community 78 - "Community 78"
Cohesion: 0.0
Nodes (0): 

### Community 79 - "Community 79"
Cohesion: 0.0
Nodes (0): 

### Community 80 - "Community 80"
Cohesion: 0.0
Nodes (0): 

### Community 81 - "Community 81"
Cohesion: 0.0
Nodes (0): 

### Community 82 - "Community 82"
Cohesion: 0.0
Nodes (0): 

### Community 83 - "Community 83"
Cohesion: 0.0
Nodes (0): 

### Community 84 - "Community 84"
Cohesion: 0.0
Nodes (0): 

### Community 85 - "Community 85"
Cohesion: 0.0
Nodes (0): 

### Community 86 - "Community 86"
Cohesion: 0.0
Nodes (0): 

### Community 87 - "Community 87"
Cohesion: 0.0
Nodes (0): 

### Community 88 - "Community 88"
Cohesion: 0.0
Nodes (0): 

### Community 89 - "Community 89"
Cohesion: 0.0
Nodes (0): 

### Community 90 - "Community 90"
Cohesion: 0.0
Nodes (0): 

### Community 91 - "Community 91"
Cohesion: 0.0
Nodes (0): 

### Community 92 - "Community 92"
Cohesion: 0.0
Nodes (0): 

## Knowledge Gaps
- **Thin community `Community 36`** (2 nodes): `replaceInDir()`, `fix_gsap.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 37`** (2 nodes): `BuilderComingSoonPanel()`, `BuilderComingSoonPanel.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 38`** (2 nodes): `RealtimeCounter.tsx`, `RealtimeCounter()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 39`** (2 nodes): `HAQBadge.tsx`, `HAQBadge()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 40`** (2 nodes): `LongText.tsx`, `LongText()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 41`** (2 nodes): `AdminGuard()`, `AdminGuard.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 42`** (2 nodes): `RiskBadge.tsx`, `RiskBadge()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 43`** (2 nodes): `HeroSection.tsx`, `HeroSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 44`** (2 nodes): `FeaturesGridSection()`, `FeaturesGridSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 45`** (2 nodes): `PricingSection.tsx`, `PricingSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 46`** (2 nodes): `TrustStatsSection.tsx`, `TrustStatsSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 47`** (2 nodes): `HowItWorksSection.tsx`, `HowItWorksSection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 48`** (2 nodes): `toggleAccordion()`, `FaqSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 49`** (2 nodes): `Footer()`, `Footer.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 50`** (2 nodes): `page.tsx`, `Home()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 51`** (2 nodes): `template.tsx`, `Template()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 52`** (2 nodes): `layout.tsx`, `RootLayout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 53`** (2 nodes): `providers.tsx`, `Providers()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 54`** (2 nodes): `page.tsx`, `ContractorTDSPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 55`** (2 nodes): `page.tsx`, `AdminIndexPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 56`** (2 nodes): `page.tsx`, `AdminNotificationsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 57`** (2 nodes): `page.tsx`, `AuthRedirectPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 58`** (2 nodes): `page.tsx`, `EscrowMechanismPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 59`** (2 nodes): `page.tsx`, `SignInPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 60`** (2 nodes): `page.tsx`, `SignUpPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 61`** (2 nodes): `page.tsx`, `DisputeResolutionPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 62`** (2 nodes): `page.tsx`, `KYCRequirementsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 63`** (2 nodes): `page.tsx`, `ContractorsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 64`** (2 nodes): `page.tsx`, `unSubscribe()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 65`** (2 nodes): `page.tsx`, `SuccessStoriesPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 66`** (2 nodes): `page.tsx`, `BuilderGuidelinesPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 67`** (2 nodes): `page.tsx`, `ProPlansPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 68`** (2 nodes): `page.tsx`, `ProjectsPage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 69`** (2 nodes): `page.tsx`, `PaymentSchedulePage()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 70`** (2 nodes): `useContractorActionItems.ts`, `useContractorActionItems()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 71`** (2 nodes): `useContractorSummary.ts`, `useContractorSummary()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 72`** (2 nodes): `useContractorProjects.ts`, `useContractorProjects()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 73`** (2 nodes): `useMyBids.ts`, `useMyBids()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 74`** (1 nodes): `index.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 75`** (1 nodes): `supabase.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 76`** (1 nodes): `supabase.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 77`** (1 nodes): `userRoutes.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 78`** (1 nodes): `webhookRoutes.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 79`** (1 nodes): `next-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 80`** (1 nodes): `next.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 81`** (1 nodes): `eslint.config.mjs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 82`** (1 nodes): `postcss.config.mjs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 83`** (1 nodes): `ConfirmModal.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 84`** (1 nodes): `AdminActionModal.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 85`** (1 nodes): `ProblemSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 86`** (1 nodes): `TestimonialsSection.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 87`** (1 nodes): `BrandLogo.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 88`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 89`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 90`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 91`** (1 nodes): `gsap.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 92`** (1 nodes): `dashboardStore.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.