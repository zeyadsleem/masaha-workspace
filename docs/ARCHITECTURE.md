# المعمارية
Monorepo: apps/web (SvelteKit), apps/api (Hono), packages/contracts (oRPC+Zod), packages/domain.
Onion Backend: domain (قواعد نقية) ← services (حالات استخدام) ← infrastructure (D1/WhatsApp) ← api (Hono/oRPC adapters). الاعتماد للداخل فقط.
Frontend: routes (صفحات رفيعة) ← features/<app> (كل تطبيق Odoo وحدة) ← shared (ui/tokens/api client). حالة الخادم عبر oRPC، حالة UI محلية.
UI/UX Odoo: Top bar + App drawer + Breadcrumb + Search/Filter + Views (List/Kanban/Calendar/Floor) + Record form + Chatter/Notifications. مدير 19 تطبيق، موظف 10.
البيانات الحالية Seed داخل API للتجربة؛ خطوة الإنتاج D1 + Auth جلسات + عزل Tenant.

## نموذج الجلسة (مهم)
- الجلسة هي الحساب المفتوح على كرسي/غرفة، وليها: مستخدم (عميل مسجل/مشترك/مستأجر أو زائر باسمه من غير تسجيل)، منتجات اشتراها أثناء الجلسة، وفواتيرها (فاتورة الخروج، وممكن آجل للمسجل بس).
- المنتج بيتحط على الجلسة مش على الشخص، والفاتورة مربوطة بالجلسة والمستخدم.
- زائر مش قاعد (زائر إيفنت) = بيع سريع بفاتورة على طول، من غير جلسة.
- المصروف داخلي للمكان (مشتريات/تنضيف/إيجار/كهربا/نت) وبيأثر على الربح والمخزون، عمره ما بيتحط على جلسة ولا مستخدم.
- الواجهة ما بتذكرش أي تفاصيل تقنية للمستخدم؛ الكلام كله بلغة الشغل.

## Essential stack (2026-12-23 fix)
- Frontend: SvelteKit 3 + Svelte 5, Fontsource Cairo local, Lucide icons only (hand SVG deleted), UI SDK Switch (one UI library, no bits-ui/shadcn parallel), svelte-sonner toasts, Motion (reduced-motion respected), date-fns ar/en, LayerChart BarChart (reports), orange light/dark, AR/EN toggle (chrome+apps; inner screens AR-first).
- Data: TanStack Query (server state + mutations/invalidation), TanStack Table v9 (invoices: sort+global filter), TanStack Form+Zod (booking), TanStack Virtual (inventory rows). All actually imported in +page.svelte.
- Backend onion: packages/domain (pure pricing 20/60, plans 300/450/700, RBAC matrix) ← apps/api/src/services ← infrastructure (store, Drizzle schema, Better Auth) ← Hono+oRPC adapter (Zod contract in packages/contracts).
- Auth/RBAC: Better Auth email/password + role field, mounted /api/auth/*; activates when D1 binding `DB` + `BETTER_AUTH_SECRET` set (501 honest until then). RBAC enforced server-side in services either way (employee: no expenses read/write; demo role header until auth DB bound).
- DB: Drizzle schema for auth + places/products/clients/work_sessions/session_items/invoices/bookings/expenses (apps/api/src/infrastructure/db/schema.mjs, drizzle.config.mjs). Runtime store still in-memory seed — D1 binding/migration is the remaining production step.
- SEO: svelte-meta-tags + JSON-LD (SoftwareApplication offers 20/60/300/450/700 + LocalBusiness), canonical, hreflang ar/en/x-default, OG/Twitter 1200x630, robots.txt, sitemap.xml, manifest, favicon, SSR prerender (content in HTML, was ssr=false).
- No Sentry / no manual-signup services. Deploy live first; GitHub push pending Zeyad reminder.

## Race-condition guards (2026-12-24)
- Auth fails closed: RPC requires a verified Better Auth session with role
  manager/employee. No default manager, no client role header. Public sign-up
  is closed; the first manager is created through a one-time atomic
  `setup_claim` in D1, employees only by the manager.
- Business data lives in D1 (`masaha-db`), never Worker memory. Seed rows are
  inserted idempotently once (`meta.seeded`) and are demo data.
- Guarded SQL claims: booking overlap `NOT EXISTS` inside the insert, partial
  unique one-open-session-per-place, conditional open->closed session claim
  with totals aggregated in SQL, stock decrements bounded in-statement,
  invoice numbers from an atomic counter, idempotency keys with unique
  constraints on booking/start/close/quick-sale/subscription/expense/client,
  credit debt via `debt_ledger` unique per invoice, subscription overlap
  guarded in-statement. Multi-write ops run in one D1 batch chained on
  `changes()`.
- Frontend: server is source of truth, no local success on failure, mutations
  disabled while in flight, queries refetch and always adopt server data.
- Gate: `npm test` includes `apps/api/test/concurrency.test.mjs` (two
  simultaneous requests per critical flow, exactly one winner).
- Remaining gaps: safe/shifts, events attendance, employees list and settings
  prices are not server-backed yet (UI says so instead of faking success);
  product catalog is still the 12-item seed, not the agreed 44.
