# مساحة — SRS (2026-12-23)

نظام إدارة ورك سبيس حقيقي: صالة 20 كرسي، 3 غرف، مكتبان شهريان.
الأسعار: ساعة 20 ج.م، حساب يوم 60 بعد 3 ساعات، اشتراكات 60/300/450/700،
مقدم غرفة 20% خلال يوم، إلغاء قبل يوم يرجّع المقدم، دفع كاش/إنستاباي/فودافون كاش/آجل للمسجل.
الجلسة = حساب مفتوح: مستخدم (مسجل/مشترك/مستأجر/زائر) + منتجات اشتراها + فواتيرها.
المصروف داخلي للمكان فقط، لا يُحمَّل على جلسة ولا مستخدم. زائر إيفنت بلا جلسة = بيع سريع.
مدير 19 تطبيقًا، موظف 10؛ الموظف يعدّل فواتير شيفتِه الحالي فقط؛ تقارير شاملة للمدير.

## الستاك (مكتبات جاهزة، مستخدمة فعلًا بالـimports)
- Frontend: SvelteKit + Svelte 5، UI SDK (Switch)، Lucide (31 أيقونة)، Fontsource Cairo محلي،
  TanStack Svelte Query/Table/Form/Virtual، LayerChart، svelte-sonner، Motion، date-fns،
  svelte-meta-tags (SEO)، mode-watcher.
- Backend: Hono + oRPC (عقد مشترك Zod في packages/contracts)، Onion:
  domain نقي ← services ← infrastructure ← Hono/oRPC adapters.
  Better Auth + Drizzle (schema D1) + RBAC على السيرفر (المصروفات للمدير فقط).
- SEO: title/description/canonical/hreflang ar+en/OG/Twitter/JSON-LD
  (SoftwareApplication + LocalBusiness بأسعار حقيقية)، robots.txt، sitemap.xml،
  manifest، favicon، og.png 1200×630، prerender + SSR.

## فجوات صريحة (لا تُخفى)
- بيانات الشغل Seed في ذاكرة الـWorker (تتصفر مع إعادة النشر)؛ D1 (masaha-db)
  مربوط ومهاجر، وBetter Auth شغال على /api/auth/* (get-session يرد 200)،
  لكن نقل بيانات الشغل نفسها إلى D1 لسه خطوة تالية. الدور من الجلسة أو header للتجربة.
- لا Tailwind/shadcn-svelte بعد (CSS مخصص + UI SDK)؛ لا Paraglide (قاموس EN صغير)؛
  لا Superforms (TanStack Form)؛ لا CI/Vitest/Playwright في هذا المشروع بعد.
- منتجات الـAPI الحالية 12 منتجًا (الكتالوج الكامل 44 في الخطة).
