# مساحة — نظام ورك سبيس
مشروع مستقل تمامًا لإدارة مساحة عمل مشتركة. لا علاقة له بأي مشروع حوكمة وكلاء.
- Frontend: SvelteKit (apps/web) — Shell زي Odoo: شريط علوي، درج تطبيقات، Views، بحث واحد.
- Backend: Hono منفصل (apps/api) على Cloudflare Worker.
- التواصل: oRPC بعقد مشترك (packages/contracts) — Type-safe RPC.
- Domain نقي (packages/domain): حساب الوقت/سقف اليوم/المقدم.
- Onion: Domain ← Application Services ← Infrastructure/API ← UI. الفرونت: routes ← features ← shared/ui.

## Stack fix 2026-12-23 (live, GitHub not pushed yet)
Live: https://masaha-workspace.pages.dev + https://masaha-api.zeyadsleem1.workers.dev (D1 `masaha-db` bound, Better Auth on).
TanStack Query/Table/Form/Virtual, Lucide only, UI SDK Switch, LayerChart, svelte-sonner, Motion, date-fns, svelte-meta-tags+JSON-LD/OG/sitemap/robots, Drizzle schema+migration applied, RBAC server-side. Details: docs/ARCHITECTURE.md.
