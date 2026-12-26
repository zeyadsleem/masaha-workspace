<script>
import '@fontsource/cairo/400.css';import '@fontsource/cairo/600.css';import '@fontsource/cairo/700.css';import '@fontsource/cairo/800.css';
import {onMount,flushSync,untrack} from 'svelte';import {browser} from '$app/environment';import {api,authApi,newKey} from '../lib/api.js';
import {MetaTags,JsonLd} from 'svelte-meta-tags';import {seo,jsonLd} from '../lib/seo.js';
import {createQuery,createMutation,useQueryClient} from '@tanstack/svelte-query';
import {toast} from 'svelte-sonner';import {format,formatDistanceToNow} from 'date-fns';import {ar,enUS} from 'date-fns/locale';
import {animate,stagger} from 'motion';import {createTable,FlexRender,renderSnippet,tableFeatures,rowSortingFeature,globalFilteringFeature,createSortedRowModel,createFilteredRowModel,filterFns,sortFns} from '@tanstack/svelte-table';
import {createVirtualizer} from '@tanstack/svelte-virtual';
import {createForm} from '@tanstack/svelte-form';import {z} from 'zod';
import {Switch as UiSwitch,SwitchThumb} from '@ui-sdk/svelte/switch';
import LayoutGrid from '@lucide/svelte/icons/layout-grid';import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';import CalendarDays from '@lucide/svelte/icons/calendar-days';
import Users from '@lucide/svelte/icons/users';import ReceiptText from '@lucide/svelte/icons/receipt-text';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';import Star from '@lucide/svelte/icons/star';
import Package from '@lucide/svelte/icons/package';import Truck from '@lucide/svelte/icons/truck';
import Wallet from '@lucide/svelte/icons/wallet';import Lock from '@lucide/svelte/icons/lock';
import ChartColumn from '@lucide/svelte/icons/chart-column';import Wrench from '@lucide/svelte/icons/wrench';
import MessageCircle from '@lucide/svelte/icons/message-circle';import IdCard from '@lucide/svelte/icons/id-card';
import Building2 from '@lucide/svelte/icons/building-2';import Settings from '@lucide/svelte/icons/settings';
import Store from '@lucide/svelte/icons/store';import Bell from '@lucide/svelte/icons/bell';
import Search from '@lucide/svelte/icons/search';import Moon from '@lucide/svelte/icons/moon';
import Sun from '@lucide/svelte/icons/sun';import Menu from '@lucide/svelte/icons/menu';
import X from '@lucide/svelte/icons/x';import Plus from '@lucide/svelte/icons/plus';
import Clock from '@lucide/svelte/icons/clock';import Coffee from '@lucide/svelte/icons/coffee';
import Check from '@lucide/svelte/icons/check';import Wifi from '@lucide/svelte/icons/wifi';
const ICONS={grid:LayoutGrid,cart:ShoppingCart,layout:LayoutDashboard,calendar:CalendarDays,users:Users,receipt:ReceiptText,refresh:RefreshCw,star:Star,box:Package,truck:Truck,wallet:Wallet,lock:Lock,chart:ChartColumn,wrench:Wrench,message:MessageCircle,id:IdCard,building:Building2,settings:Settings,shop:Store,bell:Bell,search:Search,moon:Moon,sun:Sun,menu:Menu,x:X,plus:Plus,clock:Clock,coffee:Coffee,check:Check,wifi:Wifi};
const queryClient=useQueryClient();
const APPS=[
 ['dashboard','لوحة اليوم','grid','#e8730c','both'],['pos','الكاشير','cart','#1a9e6b','both'],
 ['floor','المخطط','layout','#2f7fd0','both'],['bookings','الحجوزات','calendar','#7c5cd6','both'],
 ['clients','العملاء','users','#d0527a','both'],['invoices','الفواتير','receipt','#8a6d3b','both'],
 ['subs','الاشتراكات','refresh','#0e9aa7','both'],['events','الإيفنتات','star','#e0a100','both'],
 ['inventory','المخزون','box','#5b8c5a','manager'],['purchases','المشتريات','truck','#4a6fa5','manager'],
 ['expenses','المصروفات','wallet','#c0392b','manager'],['safe','الخزنة والشيفتات','lock','#6c5b7b','manager'],
 ['reports','التقارير','chart','#355c96','manager'],['maintenance','الصيانة والشكاوى','wrench','#9c6644','both'],
 ['whatsapp','واتساب','message','#25a35a','both'],['employees','الموظفون','id','#5a6e8c','manager'],
 ['offices','المكاتب الشهرية','building','#7a7a52','manager'],['store','التطبيقات','shop','#444','manager'],
 ['settings','الإعدادات','settings','#666','manager']];

let lang=$state('ar'),role=$state(null),authState=$state('loading'),userName=$state(''),busy=$state(0),authForm=$state({name:'',email:'',password:''}),app=$state('dashboard'),drawer=$state(false),dark=$state(false),query=$state(''),notif=$state(false),now=$state(Date.now());
let enabled=$state(Object.fromEntries(APPS.map(a=>[a[0],true])));
let prices=$state({hour:20,dayCap:60,depositPct:20});
let places=$state([]),products=$state([]),clients=$state([]),sessions=$state([]),bookings=$state([]),invoices=$state([]),expenses=$state([]),subs=$state([]);
let tickets=$state([{id:'t1',title:'كرسي 12 بيتهز',kind:'صيانة',status:'جديد'},{id:'t2',title:'النت بطيء في الغرفة الكبيرة',kind:'شكوى',status:'بيتعالج'}]);
let events=$state([{id:'ev1',name:'ورشة فريلانس',when:'الخميس 18:00',place:'غرفة كبيرة',fee:0,attendees:6},{id:'ev2',name:'مذاكرة جماعية',when:'الجمعة 12:00',place:'الصالة',fee:30,attendees:11}]);
let employees=$state([{name:'محمود',role:'موظف',shift:'صباحي 9–3',sales:640},{name:'نورهان',role:'موظفة',shift:'مسائي 3–10',sales:0}]);

let selSession=$state('quick'),cat=$state('الكل'),payMethod=$state('كاش'),quick=$state([]);
let openForm=$state(null),form=$state({});
let visible=$derived(APPS.filter(a=>(a[4]=='both'||role=='manager')&&enabled[a[0]]));
const EN={dashboard:'Today',pos:'Cashier',floor:'Floor plan',bookings:'Bookings',clients:'Clients',invoices:'Invoices',subs:'Subscriptions',events:'Events',inventory:'Inventory',purchases:'Purchases',expenses:'Expenses',safe:'Safe & shifts',reports:'Reports',maintenance:'Maintenance',whatsapp:'WhatsApp',employees:'Employees',offices:'Monthly offices',store:'Apps',settings:'Settings'};
const appName=a=>lang=='en'?EN[a[0]]:a[1];
let title=$derived(appName(APPS.find(a=>a[0]==app)||APPS[0]));
let openSessions=$derived(sessions.filter(s=>s.status=='مفتوحة'));
let cur=$derived(openSessions.find(s=>s.id==selSession)||openSessions[0]);
let cats=$derived(['الكل',...new Set(products.map(p=>p.cat))]);
let shownProducts=$derived(products.filter(p=>(cat=='الكل'||p.cat==cat)&&p.name.includes(query)));
let lowStock=$derived(products.filter(p=>p.stock<=5));
let revenue=$derived(dashboardQ.data?.revenue??0);

const mins=s=>Math.max(1,Math.round((now-s.startedAt)/60000));
const elapsed=s=>{const m=mins(s);return m<60?m+' دقيقة':Math.floor(m/60)+' س '+(m%60? (m%60)+' د':'')};
function timeCharge(s){if(s.subscribed)return 0;const p=places.find(x=>x.id==s.placeId);if(p&&p.kind=='room')return Math.ceil(mins(s)/60)*p.price;const m=mins(s),d=Math.floor(m/1440),r=m%1440;return d*prices.dayCap+Math.min(prices.dayCap,Math.ceil(r/60)*prices.hour)}
const itemsTotal=s=>s.items.reduce((a,i)=>a+i.price*i.qty,0);
const sessTotal=s=>timeCharge(s)+itemsTotal(s);
const quickTotal=$derived(quick.reduce((a,i)=>a+i.price*i.qty,0));
function say(t){toast.success(t)}
/* Page transitions: View Transitions API (280ms, direction-aware, RTL-mirrored),
   CSS fallback where unsupported, instant under prefers-reduced-motion. */
const vtSupported=browser&&'startViewTransition' in document;
const reducedMotion=()=>browser&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function transitionTo(update,forward=true){
 if(!browser||reducedMotion()){update();return}
 const rtl=lang=='ar',x=(forward?-28:28)*(rtl?1:-1);
 document.documentElement.style.setProperty('--vt-enter',x+'px');
 document.documentElement.style.setProperty('--vt-exit',(-x*.55)+'px');
 const swap=()=>{update();window.scrollTo(0,0)};
 if(!vtSupported){swap();return}
 document.startViewTransition(()=>flushSync(swap));
}
function go(a){
 if(a==app&&!drawer)return;
 const from=drawer?-1:APPS.findIndex(v=>v[0]==app),to=APPS.findIndex(v=>v[0]==a);
 transitionTo(()=>{app=a;drawer=false;query=''},to>=from);
}
function toggleDrawer(){transitionTo(()=>drawer=!drawer,!drawer)}
function openDrawer(){if(!drawer)transitionTo(()=>drawer=true,false)}
/* Intent idempotency keys: one key per user intent, kept until the server
   confirms success, and persisted in sessionStorage so a reload during a
   hung/lost response retries with the SAME key (server replays, no double
   effect). On a 409 the key is rotated only after warning the user, so a
   deliberate second click is a new intent. */
const PENDING_STORE='masaha-pending-keys';
const pendingKeys=(()=>{try{return typeof sessionStorage=='undefined'?{}
 :JSON.parse(sessionStorage.getItem(PENDING_STORE)||'{}')}catch{return{}}})();
const persistPending=()=>{try{sessionStorage.setItem(PENDING_STORE,JSON.stringify(pendingKeys))}catch{}};
const intentKey=k=>{if(!pendingKeys[k]){pendingKeys[k]=newKey();persistPending()}return pendingKeys[k]};
const clearIntent=k=>{delete pendingKeys[k];persistPending()};
/* Busy is per-operation single-flight, never a global gate: one slow request
   (bounded by the fetch timeout in api.js) cannot freeze the whole cashier. */
let inflight=$state({});
async function mutate(fn,slot,intent){
 if(slot&&inflight[slot])return null;
 if(slot)inflight={...inflight,[slot]:true};
 busy++;
 try{const r=await fn();
  await queryClient.invalidateQueries({queryKey:['masaha']});return r}
 catch(e){
  if(e?.code=='CONFLICT'){if(intent)clearIntent(intent);
   toast.error(e?.message||'العملية دي اتسجلت قبل كده بمحتوى مختلف، راجع الفواتير')}
  else if(e?.name=='TimeoutError'||e?.name=='AbortError'||/timeout|timed out|aborted/i.test(e?.message||''))
   toast.error('الاتصال بطيء ومفيش رد، جرّب تاني — إعادة المحاولة آمنة ومش هتكرر العملية');
  else toast.error(e?.message||'حصلت مشكلة، جرّب تاني');
  return null}
 finally{busy--;if(slot){const n={...inflight};delete n[slot];inflight=n}}}
const q=(key,fn)=>createQuery(()=>({queryKey:['masaha',key],queryFn:fn,enabled:browser&&authState=='in',refetchInterval:30000}));
const expensesQ=createQuery(()=>({queryKey:['masaha','expenses'],queryFn:()=>api.expenses(),enabled:browser&&authState=='in'&&role=='manager',refetchInterval:30000}));
const dashboardQ=q('dashboard',()=>api.dashboard());
const sessionsQ=q('sessions',()=>api.sessions()),productsQ=q('products',()=>api.products()),clientsQ=q('clients',()=>api.clients()),
 bookingsQ=q('bookings',()=>api.bookings()),invoicesQ=q('invoices',()=>api.invoices()),placesQ=q('places',()=>api.places()),
 subsQ=q('subscriptions',()=>api.subscriptions());
$effect(()=>{if(sessionsQ.data)sessions=sessionsQ.data});
$effect(()=>{if(productsQ.data)products=productsQ.data});
$effect(()=>{if(clientsQ.data)clients=clientsQ.data});
$effect(()=>{if(bookingsQ.data)bookings=bookingsQ.data});
$effect(()=>{if(invoicesQ.data)invoices=invoicesQ.data});
$effect(()=>{if(expensesQ.data)expenses=expensesQ.data});
$effect(()=>{if(placesQ.data)places=placesQ.data});
$effect(()=>{if(subsQ.data)subs=subsQ.data});
async function loadAuth(){
 try{const s=await authApi.session();
  if(s?.user){role=s.user.role;userName=s.user.name;authState='in';return}}catch{}
 try{const st=await authApi.setupStatus();authState=st.needsSetup?'setup':'login'}
 catch{authState='login'}
}
async function submitAuth(){if(busy)return;busy++;try{
  if(authState=='setup')await authApi.setup(authForm.name,authForm.email,authForm.password);
  await authApi.signIn(authForm.email,authForm.password);
  authForm={name:'',email:'',password:''};await loadAuth();
  if(authState=='in')say('أهلًا بيك في مساحة');
 }catch(e){toast.error(e?.message||'معرفناش ندخّلك')}finally{busy--}}
async function logout(){try{await authApi.signOut()}catch{}
 queryClient.clear();for(const k of Object.keys(pendingKeys))delete pendingKeys[k];persistPending();
 role=null;userName='';authState='login';sessions=[];invoices=[];bookings=[];expenses=[];
 places=[];products=[];clients=[];subs=[];quick=[];selSession='quick'}
onMount(()=>{loadAuth();const t=setInterval(()=>now=Date.now(),30000);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)animate('.kpis article,.tile',{opacity:[0,1],y:[12,0]},{duration:.3,delay:stagger(.04)});
 return ()=>clearInterval(t)});

async function addItem(p){
 if(selSession=='quick'){const l=quick.find(i=>i.productId==p.id);
  if(l&&l.qty>=p.stock)return toast.error('المخزون مش مكفي');
  if(l)l.qty++;else quick=[...quick,{productId:p.id,name:p.name,price:p.price,qty:1}];
  quick=[...quick];return}
 const s=cur;if(!s)return say('افتح جلسة الأول من المخطط');
 const slot='add:'+s.id+':'+p.id+':1';
 const r=await mutate(()=>api.addItem({sessionId:s.id,productId:p.id,qty:1,
  idempotencyKey:intentKey(slot)}),slot,slot);
 if(r)clearIntent(slot)}
async function decItem(s,i){
 const slot='add:'+s.id+':'+i.productId+':-1';
 const r=await mutate(()=>api.addItem({sessionId:s.id,productId:i.productId,qty:-1,
  idempotencyKey:intentKey(slot)}),slot,slot);
 if(r)clearIntent(slot)}
async function closeSession(){const s=cur;if(!s)return;
 if(payMethod=='آجل'&&!s.user.clientId)return toast.error('الآجل للعميل المسجل بس، الزائر يدفع عند الخروج');
 const k='close:'+s.id;
 const inv=await mutate(()=>api.closeSession({id:s.id,method:payMethod,idempotencyKey:intentKey(k)}),k,k);
 if(!inv)return;clearIntent(k);selSession='quick';
 say('اتقفلت جلسة '+s.user.name+' — فاتورة '+inv.id+' بـ'+inv.total+' ج.م')}
async function quickPay(){if(!quick.length)return say('ضيف منتج الأول');
 const method=payMethod=='آجل'?'كاش':payMethod;
 const inv=await mutate(()=>api.quickSale({items:quick.map(i=>({productId:i.productId,qty:i.qty})),
  method,idempotencyKey:intentKey('quick')}),'quick','quick');
 if(!inv)return;clearIntent('quick');quick=[];
 say('فاتورة '+inv.id+' بـ'+inv.total+' ج.م')}
async function startSession(place){
 const name=(form.name||'').trim();const c=clients.find(x=>x.id==form.clientId);
 const k='start:'+place.id;
 const s=await mutate(()=>api.startSession({placeId:place.id,
  userName:c?c.name:(name||'زائر'),clientId:c?.id,idempotencyKey:intentKey(k)}),k,k);
 if(!s)return;clearIntent(k);selSession=s.id;openForm=null;form={};go('pos');
 say('اتفتحت جلسة '+s.user.name+' على '+place.name)}
function clickPlace(p){if(p.status=='busy'){const s=openSessions.find(x=>x.placeId==p.id);if(s){selSession=s.id;go('pos')}}else if(p.status=='free'){form={};openForm=p}else say(p.name+' محجوزة، شوف الحجوزات')}
async function addBooking(){
 const p=places.find(x=>x.id==form.placeId)||places.find(x=>x.id=='r3');const hours=+form.hours||2;
 const b=await mutate(()=>api.createBooking({client:form.client||'عميل جديد',placeId:p.id,
  date:form.date||'اليوم',time:form.time||'18:00',hours,idempotencyKey:intentKey('booking')}),'booking','booking');
 if(!b)return;clearIntent('booking');openForm=null;form={};
 say('اتعمل الحجز، المقدم '+b.deposit+' ج.م يتدفع خلال يوم عشان يتأكد')}
async function confirmBooking(b){
 const r=await mutate(()=>api.confirmBooking({id:b.id}),'confirm:'+b.id);
 if(r)say('اتأكد حجز '+b.client)}
async function addExpense(){
 const e=await mutate(()=>api.addExpense({title:form.title||'مصروف',category:form.category||'مشتريات',
  amount:+form.amount||0,supplier:form.supplier||'',idempotencyKey:intentKey('expense')}),'expense','expense');
 if(!e)return;clearIntent('expense');openForm=null;form={};
 say('اتسجل المصروف '+e.amount+' ج.م')}
async function addClient(){
 const c=await mutate(()=>api.addClient({name:form.name||'عميل جديد',phone:form.phone||undefined,
  type:form.type||'عميل',idempotencyKey:intentKey('client')}),'client','client');
 if(!c)return;clearIntent('client');openForm=null;form={};say('اتضاف العميل')}
async function sellSub(plan){
 const name=(form.name||'').trim();if(!name)return toast.error('اكتب اسم العميل الأول');
 const c=clients.find(x=>x.name==name);
 const slot='sub:'+plan.name+':'+name;
 const sub=await mutate(()=>api.sellSubscription({plan:plan.name,userName:name,clientId:c?.id,
  method:'كاش',idempotencyKey:intentKey(slot)}),slot,slot);
 if(!sub)return;clearIntent(slot);form={};
 say('اشتراك '+plan.name+' بـ'+plan.price+' ج.م — فاتورة '+sub.invoiceId)}
async function adjustStock(p,delta){
 const slot='stock:'+p.id+':'+delta;
 const r=await mutate(()=>api.adjustStock({productId:p.id,delta,
  idempotencyKey:intentKey(slot)}),slot,slot);
 if(r)clearIntent(slot)}
const PLANS=[{name:'يوم كامل',price:60,note:'بعد 3 ساعات اليوم بيتحسب 60'},{name:'أسبوعي',price:300,note:'7 أيام'},{name:'أسبوعين',price:450,note:'14 يوم'},{name:'شهري',price:700,note:'30 يوم'}];
const alerts=$derived([...lowStock.map(p=>({t:'المخزون بيخلص: '+p.name+' ('+p.stock+')',app:'inventory'})),
 ...bookings.filter(b=>b.status=='بانتظار المقدم').map(b=>({t:'حجز '+b.client+' مستني المقدم '+b.deposit+' ج.م',app:'bookings'})),
 ...tickets.filter(t=>t.status=='جديد').map(t=>({t:t.kind+': '+t.title,app:'maintenance'}))]);
const invFeatures=tableFeatures({globalFilteringFeature,rowSortingFeature,filteredRowModel:createFilteredRowModel(),sortedRowModel:createSortedRowModel(),filterFns,sortFns});
const invTable=createTable({features:invFeatures,columns:[
 {accessorKey:'id',header:'الفاتورة'},{accessorKey:'user',header:'المستخدم'},
 {id:'session',accessorFn:r=>r.sessionId?'جلسة':'بيع سريع',header:'النوع'},
 {accessorKey:'total',header:'الإجمالي (ج.م)'},{accessorKey:'method',header:'الدفع'},{accessorKey:'status',header:'الحالة'}],
 get data(){return invoices},get state(){return {globalFilter:query}}});
/* TanStack Virtual: inventory rows */
let invScroll=$state(null);
const invVirtual=createVirtualizer({count:0,getScrollElement:()=>invScroll,estimateSize:()=>52,overscan:6});
$effect(()=>{const count=products.filter(p=>p.name.includes(query)).length;untrack(()=>$invVirtual.setOptions({count}))});
/* TanStack Form + Zod: booking */
const bookingForm=createForm(()=>({defaultValues:{client:'',placeId:'r3',time:'18:00',hours:2},
 validators:{onSubmit:z.object({client:z.string().min(2,'اكتب اسم العميل'),placeId:z.string().min(1),time:z.string().min(4),hours:z.number().min(1).max(12)})},
 onSubmit:async({value})=>{form={...value};await addBooking()}}));
const badge=a=>a=='pos'?openSessions.length:a=='bookings'?bookings.filter(b=>b.status=='بانتظار المقدم').length:a=='inventory'?lowStock.length:a=='maintenance'?tickets.filter(t=>t.status=='جديد').length:0;
</script>

{#snippet icon(n,s=20)}{@const I=ICONS[n]}<I size={s} strokeWidth={1.8} aria-hidden="true"/>{/snippet}

<MetaTags title={seo.title} description={seo.description} openGraph={{type:'website',url:seo.url,title:seo.title,description:seo.description,siteName:'مساحة',locale:'ar_EG',images:[{url:seo.image,width:1200,height:630,alt:'مساحة — نظام الورك سبيس'}]}} twitter={{cardType:'summary_large_image',title:seo.title,description:seo.description,image:seo.image}} additionalMetaTags={[{name:'robots',content:'index,follow'}]}/>
<JsonLd schema={jsonLd}/>
<div class:dark class="shell" dir={lang=='ar'?'rtl':'ltr'} lang={lang}>
{#if authState!='in'}
 <main class="authwrap"><section class="panel authcard">
  <span class="mark big">م</span><h1>مساحة</h1>
  {#if authState=='loading'}<p class="muted">بنجهّز المكان…</p>
  {:else}
   <p class="muted">{authState=='setup'?'أول مرة هنا؟ اعمل حساب المدير، وبعدها التسجيل هيتقفل والمدير بس اللي يعمل حسابات الموظفين.':'سجّل دخولك عشان تشتغل على بيانات المكان الحقيقية.'}</p>
   {#if authState=='setup'}<label>اسم المدير<input bind:value={authForm.name} autocomplete="name"></label>{/if}
   <label>الإيميل<input bind:value={authForm.email} type="email" autocomplete="email" dir="ltr"></label>
   <label>كلمة السر<input bind:value={authForm.password} type="password" autocomplete={authState=='setup'?'new-password':'current-password'} dir="ltr"></label>
   <button class="primary wide" disabled={busy>0} onclick={submitAuth}>{busy?'لحظة…':authState=='setup'?'إنشاء حساب المدير':'دخول'}</button>
  {/if}
 </section></main>
{:else}
<header>
 <button class="hbtn" aria-label="التطبيقات" onclick={toggleDrawer}>{@render icon(drawer?'x':'menu',22)}</button>
 <button class="logo" onclick={openDrawer}><span class="mark">م</span>{lang=='en'?'Masaha':'مساحة'}</button>
 <nav class="crumb"><button onclick={openDrawer}>التطبيقات</button><span>/</span><strong>{drawer?(lang=='en'?'All apps':'كل التطبيقات'):title}</strong></nav>
 <label class="search">{@render icon('search',17)}<input bind:value={query} placeholder="ابحث… منتج، عميل، فاتورة"></label>
 <div class="hspacer"></div>
 <button class="hbtn bell" aria-label="الإشعارات" onclick={()=>notif=!notif}>{@render icon('bell',21)}{#if alerts.length}<i>{alerts.length}</i>{/if}</button>
 <button class="hbtn" aria-label="الثيم" onclick={()=>dark=!dark}>{@render icon(dark?'sun':'moon',20)}</button>
 <div class="userchip"><span class="uname">{userName}</span><span class="urole">{role=='manager'?(lang=='en'?'Manager':'مدير'):(lang=='en'?'Employee':'موظف')}</span></div><button class="logout" onclick={logout}>{lang=='en'?'Sign out':'خروج'}</button>
 <div class="avatar">{(userName||'م').slice(0,1)}</div>
 {#if notif}<div class="notif"><h3>الإشعارات</h3>{#each alerts as a}<button onclick={()=>{go(a.app);notif=false}}>{a.t}</button>{:else}<p>مفيش تنبيهات دلوقتي</p>{/each}</div>{/if}
</header>

{#key drawer?'drawer':app}
<div class="view" class:vt-fallback={!vtSupported}>
{#if drawer}
 <section class="drawer">
  <h2>{lang=='en'?(role=='manager'?'Manager apps':'Employee apps'):'تطبيقات '+(role=='manager'?'المدير':'الموظف')}</h2>
  <div class="appgrid">{#each visible as a}
   <button class="tile" onclick={()=>go(a[0])}><span class="tileicon" style="background:{a[3]}">{@render icon(a[2],30)}{#if badge(a[0])}<i>{badge(a[0])}</i>{/if}</span>{appName(a)}</button>
  {/each}</div>
 </section>
{:else}
<main>
 <div class="control">
  <div><h1>{title}</h1><p>{app=='pos'?'المنتج بيتحط على جلسة المستخدم، والحساب كله عند الخروج':app=='expenses'?'مصروفات المكان الداخلية، مش بتتحط على عميل ولا جلسة':format(now,'EEEE d MMMM',{locale:lang=='en'?enUS:ar})+(lang=='en'?' · Morning shift · 9am–10pm':' · شيفت صباحي · 9 صباحًا – 10 مساءً')}</p></div>
  <div class="actions">
   {#if app=='bookings'}<button class="primary" onclick={()=>{form={placeId:'r3',hours:2};openForm='booking'}}>{@render icon('plus',17)} حجز جديد</button>
   {:else if app=='clients'}<button class="primary" onclick={()=>{form={};openForm='client'}}>{@render icon('plus',17)} عميل جديد</button>
   {:else if app=='expenses'}<button class="primary" onclick={()=>{form={category:'مشتريات'};openForm='expense'}}>{@render icon('plus',17)} مصروف جديد</button>
   {:else if app=='floor'}<button class="primary" onclick={()=>go('bookings')}>حجز غرفة</button>
   {:else}<button class="primary" onclick={()=>go('floor')}>{@render icon('plus',17)} جلسة جديدة</button>{/if}
  </div>
 </div>

 {#if app=='dashboard'}
  <section class="kpis">
   <article><small>إيراد اليوم</small><b>{revenue.toLocaleString('en-US')} ج.م</b><em>كاش وإنستاباي وفودافون كاش</em></article>
   <article><small>جلسات مفتوحة</small><b>{openSessions.length}</b><em>من 20 كرسي و3 غرف</em></article>
   <article><small>حجوزات قادمة</small><b>{bookings.length}</b><em>{bookings[0]?.place} {bookings[0]?.time}</em></article>
   <article class:warn={lowStock.length}><small>مخزون بيخلص</small><b>{lowStock.length}</b><em>{lowStock.map(p=>p.name).join('، ')||'تمام'}</em></article>
  </section>
  <div class="cols">
   <section class="panel grow"><div class="phead"><h2>المكان دلوقتي</h2><button class="link" onclick={()=>go('floor')}>المخطط كامل</button></div>
    <div class="minifloor">{#each places.filter(p=>p.kind=='chair') as p}<button class="seat {p.status}" title={p.name} onclick={()=>clickPlace(p)}>{p.id.slice(1)}</button>{/each}</div>
    <div class="roomrow">{#each places.filter(p=>p.kind!='chair') as p}<button class="roomchip {p.status}" onclick={()=>clickPlace(p)}><b>{p.name}</b><small>{p.status=='free'?'فاضية':p.status=='busy'?'مشغولة':'محجوزة'}</small></button>{/each}</div>
   </section>
   <section class="panel"><div class="phead"><h2>جلسات مفتوحة</h2><button class="link" onclick={()=>go('pos')}>الكاشير</button></div>
    {#each openSessions as s}<button class="sessrow" onclick={()=>{selSession=s.id;go('pos')}}><span class="who"><b>{s.user.name}</b><small>{s.place} · {s.user.type} · من {elapsed(s)}</small></span><strong>{sessTotal(s)} ج.م</strong></button>
    {:else}<p class="muted">مفيش جلسات مفتوحة، دوس على كرسي فاضي في المخطط.</p>{/each}
   </section>
  </div>

 {:else if app=='pos'}
  <div class="pos">
   <aside class="panel sessions">
    <h2>الجلسات المفتوحة</h2>
    {#each openSessions as s}<button class="sesscard" class:on={selSession==s.id} onclick={()=>selSession=s.id}>
      <span class="who"><b>{s.user.name}</b><small>{s.place} · {s.user.type}</small><small>من {elapsed(s)} · {s.items.reduce((a,i)=>a+i.qty,0)} منتج</small></span>
      <strong>{sessTotal(s)} ج.م</strong></button>{/each}
    <button class="sesscard quick" class:on={selSession=='quick'} onclick={()=>selSession='quick'}>
      <span class="who"><b>بيع سريع</b><small>زائر مش قاعد في جلسة، زي زائر إيفنت</small></span><strong>{quickTotal} ج.م</strong></button>
    <button class="ghost" onclick={()=>go('floor')}>{@render icon('plus',16)} افتح جلسة من المخطط</button>
   </aside>
   <section class="panel grow">
    {#if selSession=='quick'}
     <div class="phead"><h2>بيع سريع لزائر</h2><span class="pill">فاتورة على طول، من غير جلسة</span></div>
     {#each quick as i}<div class="line"><span>{i.name} × {i.qty}</span><b>{i.price*i.qty} ج.م</b></div>{:else}<p class="muted">اختار منتجات من تحت.</p>{/each}
    {:else if cur}
     <div class="phead"><h2>{cur.user.name} <small class="muted">· {cur.place} · {cur.user.type}</small></h2><span class="pill">من {elapsed(cur)}</span></div>
     <div class="line"><span>وقت القعدة{timeCharge(cur)>=prices.dayCap&&places.find(p=>p.id==cur.placeId)?.kind=='chair'?' (حساب يوم)':''}</span><b>{timeCharge(cur)} ج.م</b></div>
     {#each cur.items as i}<div class="line"><span>{i.name}</span><span class="qty"><button onclick={()=>decItem(cur,i)}>−</button>{i.qty}<button onclick={()=>addItem(products.find(p=>p.id==i.productId))}>+</button></span><b>{i.price*i.qty} ج.م</b></div>
     {:else}<p class="muted">لسه مفيش منتجات على الجلسة دي.</p>{/each}
    {/if}
    <div class="chips">{#each cats as c}<button class:on={cat==c} onclick={()=>cat=c}>{c}</button>{/each}</div>
    <div class="products">{#each shownProducts as p}<button class="prod" disabled={p.stock<=0||inflight['add:'+(cur?.id||'')+':'+p.id+':1']} onclick={()=>addItem(p)}><b>{p.name}</b><small>{p.stock<=5?'باقي '+p.stock+' بس':p.cat}</small><strong>{p.price} ج.م</strong></button>{/each}</div>
    <div class="paybar">
     <div class="methods">{#each ['كاش','إنستاباي','فودافون كاش','آجل'] as m}<button class:on={payMethod==m} onclick={()=>payMethod=m}>{m}</button>{/each}</div>
     {#if selSession=='quick'}<button class="primary big" onclick={quickPay}>دفع {quickTotal} ج.م</button>
     {:else if cur}<button class="primary big" onclick={closeSession}>إنهاء الجلسة ودفع {sessTotal(cur)} ج.م</button>{/if}
    </div>
   </section>
  </div>

 {:else if app=='floor'}
  <section class="panel">
   <div class="phead"><h2>مخطط الشقة</h2><p class="legend"><i class="free"></i>فاضي <i class="busy"></i>مشغول <i class="booked"></i>محجوز</p></div>
   <div class="apartment">
    <div class="hall"><h3>الصالة المشتركة — 20 كرسي</h3>
     <div class="tables">{#each [0,1,2,3,4] as t}<div class="table">{#each places.filter(p=>p.kind=='chair').slice(t*4,t*4+4) as p}<button class="seat big {p.status}" onclick={()=>clickPlace(p)}>{p.id.slice(1)}<small>{p.status=='busy'?(openSessions.find(s=>s.placeId==p.id)?.user.name||''):''}</small></button>{/each}</div>{/each}</div>
    </div>
    <div class="side-rooms">
     {#each places.filter(p=>p.kind=='room') as p}<button class="room {p.status}" onclick={()=>clickPlace(p)}><b>{p.name}</b><small>{p.capacity} أفراد · {p.price} ج.م/ساعة</small><span class="pill">{p.status=='free'?'فاضية':p.status=='busy'?(openSessions.find(s=>s.placeId==p.id)?.user.name||'مشغولة'):'محجوزة '+ (bookings.find(b=>b.place==p.name)?.time||'')}</span></button>{/each}
     {#each places.filter(p=>p.kind=='office') as p}<button class="room office {p.status}" onclick={()=>go('offices')}><b>{p.name}</b><small>{p.price.toLocaleString('en-US')} ج.م/شهر</small><span class="pill">{p.status=='busy'?'مستأجر':'فاضي'}</span></button>{/each}
     <div class="cafe">{@render icon('coffee',20)} كاونتر الكافيه والكاشير</div>
    </div>
   </div>
   <p class="muted">دوس على مكان فاضي عشان تفتح جلسة، وعلى المشغول عشان تروح لحسابه في الكاشير.</p>
  </section>

 {:else if app=='bookings'}
  <section class="panel"><table><thead><tr><th>العميل</th><th>المكان</th><th>الموعد</th><th>الإجمالي</th><th>المقدم {prices.depositPct}%</th><th>الحالة</th><th></th></tr></thead>
   <tbody>{#each bookings.filter(b=>b.client.includes(query)||b.place.includes(query)) as b}<tr><td><b>{b.client}</b></td><td>{b.place}</td><td>{b.date} · {b.time} · {b.hours} س</td><td>{b.total} ج.م</td><td>{b.deposit} ج.م</td><td><span class="badge" class:ok={b.status=='مؤكد'}>{b.status}</span></td>
   <td>{#if b.status!='مؤكد'}<button class="link" disabled={inflight['confirm:'+b.id]} onclick={()=>confirmBooking(b)}>المقدم اتدفع</button>{/if}</td></tr>{/each}</tbody></table>
   <p class="muted">الحجز بيتأكد بعد دفع المقدم خلال يوم، والإلغاء قبل يوم بيرجع المقدم.</p></section>

 {:else if app=='clients'}
  <section class="panel"><table><thead><tr><th>العميل</th><th>النوع</th><th>الموبايل</th><th>آجل</th><th>نقاط</th><th></th></tr></thead>
   <tbody>{#each clients.filter(c=>c.name.includes(query)) as c}<tr><td><b>{c.name}</b></td><td><span class="badge">{c.type}</span></td><td dir="ltr">{c.phone}</td><td>{c.debt?c.debt+' ج.م':'—'}</td><td>{c.points}</td>
   <td><button class="link" onclick={()=>go('floor')}>افتح جلسة</button></td></tr>{/each}</tbody></table>
   <p class="muted">الزائر مش لازم يسجل، بيقعد بجلسة باسمه ويدفع عند الخروج. التسجيل بيفيد في الآجل والنقاط والاشتراكات.</p></section>

 {:else if app=='invoices'}
  <section class="panel"><table><thead>{#each invTable.getHeaderGroups() as g}<tr>{#each g.headers as h}<th><button class="link" onclick={h.column.getToggleSortingHandler()}><FlexRender header={h}/>{h.column.getIsSorted()=='asc'?' ↑':h.column.getIsSorted()=='desc'?' ↓':''}</button></th>{/each}</tr>{/each}</thead>
   <tbody>{#each invTable.getRowModel().rows as row (row.id)}<tr>{#each row.getVisibleCells() as cell}<td><FlexRender {cell}/></td>{/each}</tr>{/each}</tbody></table>
   <p class="muted">جدول قابل للفرز والبحث من شريط البحث فوق.</p></section>
 {:else if app=='subs'}
  <div class="cards">{#each PLANS as p}<article class="panel plan"><h2>{p.name}</h2><b>{p.price} ج.م</b><p class="muted">{p.note} · المنتجات بتتحاسب عادي</p>
   <input placeholder="اسم العميل" bind:value={form.name}><button class="primary" onclick={()=>sellSub(p)}>بيع الاشتراك</button></article>{/each}</div>

 {:else if app=='events'}
  <div class="cards">{#each events as e}<article class="panel"><h2>{e.name}</h2><p>{e.when} · {e.place}</p><p class="muted">{e.fee?'رسوم دخول '+e.fee+' ج.م':'من غير رسوم دخول'} · {e.attendees} حاضر</p>
   <button class="ghost" onclick={()=>{e.attendees++;events=[...events];say('اتسجل حضور في '+e.name)}}>تسجيل حضور</button>
   <button class="ghost" onclick={()=>{selSession='quick';go('pos')}}>بيع منتج لزائر</button></article>{/each}</div>

 {:else if app=='inventory'}
  <section class="panel"><div class="vhead"><span>المنتج</span><span>التصنيف</span><span>السعر</span><span>المخزون</span><span></span></div>
   <div class="vscroll" bind:this={invScroll}><div style="height:{$invVirtual.getTotalSize()}px;position:relative">
   {#each $invVirtual.getVirtualItems() as vi (vi.key)}{@const p=products.filter(x=>x.name.includes(query))[vi.index]}
    <div class="vrow" style="transform:translateY({vi.start}px)"><b>{p.name}</b><span>{p.cat}</span><span>{p.price} ج.م</span>
    <span class="badge" class:bad={p.stock<=5}>{p.stock}</span>
    <span class="qty"><button disabled={inflight['stock:'+p.id+':-1']} onclick={()=>adjustStock(p,-1)}>−</button><button disabled={inflight['stock:'+p.id+':1']} onclick={()=>adjustStock(p,1)}>+</button></span></div>{/each}
   </div></div></section>
 {:else if app=='purchases'}
  <section class="panel"><table><thead><tr><th>الشراء</th><th>المورد</th><th>المبلغ</th><th>امتى</th></tr></thead>
   <tbody>{#each expenses.filter(e=>e.category=='مشتريات') as p}<tr><td><b>{p.title}</b></td><td>{p.supplier}</td><td>{p.amount} ج.م</td><td>{p.when}</td></tr>{/each}</tbody></table>
   <button class="ghost" onclick={()=>{form={category:'مشتريات'};openForm='expense'}}>تسجيل شراء جديد</button></section>

 {:else if app=='expenses'}
  <section class="panel"><table><thead><tr><th>المصروف</th><th>النوع</th><th>المورد</th><th>المبلغ</th><th>امتى</th></tr></thead>
   <tbody>{#each expenses as e}<tr><td><b>{e.title}</b></td><td>{e.category}</td><td>{e.supplier}</td><td>{e.amount} ج.م</td><td>{e.when}</td></tr>{/each}</tbody></table>
   <p class="muted">دي فلوس المكان بيصرفها (بن، شاي، كراسات، تنضيف، إيجار، كهربا، نت) وبتتحسب في الربح، مش على أي عميل.</p></section>

 {:else if app=='safe'}
  <div class="cards">
   <article class="panel"><h2>شيفت صباحي 9–3</h2><p>محمود · كاش متوقع <b>1,240 ج.م</b></p><button class="primary" onclick={()=>toast.info('تسليم الشيفت لسه مش مربوط بالخادم')}>تسليم الكاش</button></article>
   <article class="panel"><h2>شيفت مسائي 3–10</h2><p>نورهان · لسه مبدأش</p><button class="ghost" onclick={()=>toast.info('بدء الشيفت لسه مش مربوط بالخادم')}>بدء الشيفت</button></article>
   <article class="panel"><h2>الخزنة</h2><p>أمانات: 2 · إغلاق اليوم لسه</p><button class="ghost" onclick={()=>toast.info('إغلاق اليوم لسه مش مربوط بالخادم')}>إغلاق اليوم</button></article>
  </div>

 {:else if app=='reports'}
  <section class="panel"><h2>إيراد الأسبوع</h2>
   <div class="chartbox">{#await import('../lib/ReportsChart.svelte') then m}<m.default/>{/await}</div>
   <div class="cols"><div><h3>أكتر منتجات</h3><p>قهوة تركي · شاي · شيبسي</p></div><div><h3>الإشغال</h3><p>الصالة {Math.round(openSessions.length/20*100)}% دلوقتي</p></div>
   <div><h3>المصروفات</h3><p>{expenses.reduce((a,e)=>a+e.amount,0)} ج.م</p></div></div></section>

 {:else if app=='maintenance'}
  <section class="panel">{#each tickets as t}<div class="line"><span><b>{t.title}</b> <span class="badge">{t.kind}</span></span><span class="badge" class:ok={t.status=='اتحل'}>{t.status}</span>
   {#if t.status!='اتحل'}<button class="link" onclick={()=>{t.status='اتحل';tickets=[...tickets]}}>اتحل</button>{/if}</div>{/each}
   <div class="inlineform"><input placeholder="بلاغ جديد…" bind:value={form.title}><button class="primary" onclick={()=>{if(form.title){tickets=[{id:'t'+Date.now(),title:form.title,kind:'صيانة',status:'جديد'},...tickets];form={}}}}>إضافة</button></div></section>

 {:else if app=='whatsapp'}
  <div class="cols"><section class="panel grow"><h2>ابعت للعملاء</h2>
   {#each clients as c}<div class="line"><span><b>{c.name}</b><small class="muted"> {c.type}{c.debt?' · آجل '+c.debt+' ج.م':''}</small></span>
    <span><button class="ghost" onclick={()=>say('اتبعتت الفاتورة لـ'+c.name)}>الفاتورة</button>
    {#if c.debt}<button class="ghost" onclick={()=>say('اتبعت تذكير الآجل لـ'+c.name)}>تذكير آجل</button>{/if}</span></div>{/each}</section>
   <section class="panel center"><h2>واي فاي المكان</h2><div class="qr">{#each Array(49) as _,i}<i class:on={(i*7+i*i)%3==0}></i>{/each}</div>
    <p><b>Masaha-WiFi</b></p><p class="muted">العميل يمسح الكود ويدخل على طول</p></section></div>

 {:else if app=='employees'}
  <section class="panel"><table><thead><tr><th>الموظف</th><th>الشيفت</th><th>مبيعاته النهاردة</th></tr></thead>
   <tbody>{#each employees as e}<tr><td><b>{e.name}</b></td><td>{e.shift}</td><td>{e.sales} ج.م</td></tr>{/each}</tbody></table>
   <p class="muted">الموظف بيشوف تطبيقاته ومبيعاته بس، ويعدل فواتير شيفتِه الحالي.</p></section>

 {:else if app=='offices'}
  <div class="cards">{#each places.filter(p=>p.kind=='office') as p}<article class="panel"><h2>{p.name}</h2><b>{p.price.toLocaleString('en-US')} ج.م/شهر</b>
   <p class="muted">{p.status=='busy'?'كريم عادل · التجديد 1 يناير · منتجاته بتتحاسب يومي':'فاضي وجاهز للإيجار'}</p>
   <button class="ghost" onclick={()=>say(p.status=='busy'?'اتسجل تجديد '+p.name:'اتفتح حجز '+p.name)}>{p.status=='busy'?'تجديد الشهر':'تأجير'}</button></article>{/each}</div>

 {:else if app=='store'}
  <section class="panel"><p class="muted">شغل أو وقف أي تطبيق، البيانات بتفضل موجودة.</p>
   <div class="appgrid small">{#each APPS.filter(a=>a[0]!='store') as a}<div class="tile" class:off={!enabled[a[0]]}>
    <span class="tileicon" style="background:{a[3]}">{@render icon(a[2],26)}</span>{appName(a)}<UiSwitch checked={enabled[a[0]]} onCheckedChange={v=>enabled[a[0]]=v===true} aria-label={appName(a)} class="uiswitch"><SwitchThumb class="uithumb"/></UiSwitch><small>{enabled[a[0]]?'شغال':'واقف'}</small></div>{/each}</div></section>

 {:else if app=='settings'}
  <section class="panel form">
   <label>سعر الساعة (ج.م)<input type="number" bind:value={prices.hour}></label>
   <label>حساب اليوم بعد 3 ساعات (ج.م)<input type="number" bind:value={prices.dayCap}></label>
   <label>مقدم حجز الغرفة (%)<input type="number" bind:value={prices.depositPct}></label>
   <label>اسم شبكة الواي فاي<input value="Masaha-WiFi"></label>
   <label>مواعيد الشغل<input value="9 صباحًا – 10 مساءً"></label>
   <button class="primary" onclick={()=>say('اتحفظت الإعدادات')}>حفظ</button>
   <p class="muted">المدير بس يقدر يعدل الأسعار والأسماء والإعدادات.</p></section>
 {/if}
</main>
{/if}
</div>
{/key}

{#if openForm}
 <div class="overlay" role="presentation" onclick={e=>{if(e.target==e.currentTarget)openForm=null}}>
  <div class="modal">
   {#if typeof openForm=='object'}
    <h2>جلسة جديدة على {openForm.name}</h2>
    <label>المستخدم<select bind:value={form.clientId}><option value="">زائر (من غير تسجيل)</option>{#each clients as c}<option value={c.id}>{c.name} — {c.type}</option>{/each}</select></label>
    {#if !form.clientId}<label>اسم الزائر (اختياري)<input bind:value={form.name} placeholder="زائر"></label>{/if}
    <p class="muted">الساعة {openForm.kind=='room'?openForm.price+' ج.م':prices.hour+' ج.م، وبعد 3 ساعات اليوم '+prices.dayCap+' ج.م'}. المنتجات هتتحط على الجلسة دي.</p>
    <div class="modalbtns"><button class="ghost" onclick={()=>openForm=null}>إلغاء</button><button class="primary" onclick={()=>startSession(openForm)}>ابدأ الجلسة</button></div>
   {:else if openForm=='booking'}
    <h2>حجز جديد</h2>
    <bookingForm.Field name="client">{#snippet children(f)}<label>العميل<input value={f.state.value} oninput={e=>f.handleChange(e.currentTarget.value)} onblur={f.handleBlur} placeholder="اسم العميل أو الفريق">{#each f.state.meta.errors as e}<small class="err">{e?.message||e}</small>{/each}</label>{/snippet}</bookingForm.Field>
    <bookingForm.Field name="placeId">{#snippet children(f)}<label>المكان<select value={f.state.value} onchange={e=>f.handleChange(e.currentTarget.value)}>{#each places.filter(p=>p.kind=='room') as p}<option value={p.id}>{p.name} — {p.price} ج.م/ساعة</option>{/each}</select></label>{/snippet}</bookingForm.Field>
    <div class="row2">
    <bookingForm.Field name="time">{#snippet children(f)}<label>الموعد<input value={f.state.value} oninput={e=>f.handleChange(e.currentTarget.value)} placeholder="18:00"></label>{/snippet}</bookingForm.Field>
    <bookingForm.Field name="hours">{#snippet children(f)}<label>عدد الساعات<input type="number" value={f.state.value} oninput={e=>f.handleChange(e.currentTarget.valueAsNumber||0)}>{#each f.state.meta.errors as e}<small class="err">{e?.message||e}</small>{/each}</label>{/snippet}</bookingForm.Field></div>
    <p class="muted">المقدم {prices.depositPct}% يتدفع خلال يوم عشان الحجز يتأكد.</p>
    <div class="modalbtns"><button class="ghost" onclick={()=>openForm=null}>إلغاء</button><button class="primary" onclick={()=>bookingForm.handleSubmit()}>احجز</button></div>
   {:else if openForm=='client'}
    <h2>عميل جديد</h2>
    <label>الاسم<input bind:value={form.name}></label>
    <label>الموبايل<input bind:value={form.phone} inputmode="tel"></label>
    <label>النوع<select bind:value={form.type}><option>عميل</option><option>مشترك</option><option>مستأجر شهري</option></select></label>
    <div class="modalbtns"><button class="ghost" onclick={()=>openForm=null}>إلغاء</button><button class="primary" onclick={addClient}>إضافة</button></div>
   {:else if openForm=='expense'}
    <h2>مصروف للمكان</h2>
    <label>المصروف<input bind:value={form.title} placeholder="بن وشاي، تنضيف، كراسات…"></label>
    <div class="row2"><label>المبلغ (ج.م)<input type="number" bind:value={form.amount}></label>
    <label>النوع<select bind:value={form.category}><option>مشتريات</option><option>خدمات</option><option>إيجار</option><option>كهربا ونت</option><option>صيانة</option></select></label></div>
    <label>المورد (اختياري)<input bind:value={form.supplier}></label>
    <div class="modalbtns"><button class="ghost" onclick={()=>openForm=null}>إلغاء</button><button class="primary" onclick={addExpense}>تسجيل</button></div>
   {/if}
  </div>
 </div>
{/if}

<nav class="mobile">
 <button class:on={drawer} onclick={toggleDrawer}>{@render icon('grid',21)}<small>التطبيقات</small></button>
 <button class:on={app=='floor'&&!drawer} onclick={()=>go('floor')}>{@render icon('layout',21)}<small>المخطط</small></button>
 <button class:on={app=='pos'&&!drawer} onclick={()=>go('pos')}>{@render icon('cart',21)}<small>الكاشير</small></button>
 <button class:on={app=='dashboard'&&!drawer} onclick={()=>go('dashboard')}>{@render icon('chart',21)}<small>اليوم</small></button>
</nav>
{/if}
</div>

<style>
:global(*){box-sizing:border-box}
:global(html,body){overflow-x:hidden}:global(body){margin:0;font-family:Cairo,system-ui,sans-serif;background:#faf6f1;color:#2b2118}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer}
.shell{min-height:100vh;--bg:#faf6f1;--card:#fff;--line:#eee0d2;--muted:#8a7462;--brand:#e8730c;--brand-d:#c65a00;--soft:#fff3e8;--ink:#2b2118}
.shell.dark{--bg:#1c1510;--card:#2a2019;--line:#43332a;--muted:#c4a98f;--soft:#3a2a1c;--ink:#fdf3e7;background:var(--bg);color:#fdf3e7}
header{height:54px;background:linear-gradient(90deg,#9a4300,#e8730c);color:#fff;display:flex;align-items:center;gap:10px;padding:0 12px;position:sticky;top:0;z-index:20;box-shadow:0 1px 8px #7a3b0033}
.hbtn{background:none;border:0;color:#fff;display:grid;place-items:center;width:38px;height:38px;border-radius:9px;position:relative}
.hbtn:hover{background:#ffffff26}
.bell i{position:absolute;top:2px;inset-inline-start:20px;background:#ffd166;color:#5b3a00;border-radius:99px;font-size:10px;font-weight:800;padding:0 5px;font-style:normal}
.logo{background:none;border:0;color:#fff;font-weight:800;font-size:19px;display:flex;align-items:center;gap:8px}
.mark{width:30px;height:30px;border-radius:9px;background:#fff;color:var(--brand-d);display:grid;place-items:center;font-size:17px}
.crumb{display:flex;gap:7px;align-items:center;font-size:14px;opacity:.95}
.crumb button{background:none;border:0;color:#fff;opacity:.85}
.search{display:flex;align-items:center;gap:7px;background:#ffffff2b;border-radius:9px;padding:6px 10px;margin-inline-start:14px}
.search input{background:none;border:0;color:#fff;outline:0;width:190px}
.search input::placeholder{color:#ffe8d6}
.hspacer{flex:1}
.authwrap{display:grid;place-items:center;min-height:100dvh;padding:20px}
.authcard{width:min(420px,100%);display:grid;gap:12px;text-align:center}
.authcard label{text-align:start;display:grid;gap:6px;font-weight:700}
.authcard input{padding:11px 12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:inherit;font:inherit}
.mark.big{width:54px;height:54px;font-size:28px;margin:0 auto}
.primary.wide{width:100%;padding:12px}
.userchip{display:grid;line-height:1.15;text-align:start;min-width:0}
.uname{font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px}
.urole{font-size:11px;color:#ffe8d6;white-space:nowrap}
.logout{border:0;background:#00000026;color:#fff;border-radius:99px;padding:5px 12px;font-size:13px;font-weight:700;white-space:nowrap}
.avatar{width:34px;height:34px;border-radius:50%;background:#fff;color:var(--brand-d);display:grid;place-items:center;font-weight:800}
.notif{position:absolute;top:58px;inset-inline-end:12px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 40px #0003;padding:12px;width:min(340px,92vw);display:grid;gap:6px}
.notif h3{margin:2px 4px;color:var(--ink)} .notif p{color:var(--ink)}
.notif button{text-align:start;background:var(--soft);color:var(--ink);border:0;border-radius:9px;padding:10px;font-weight:600}
main{max-width:1180px;margin:0 auto;padding:20px 18px 40px}
.control{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;margin-bottom:16px;flex-wrap:wrap}
.control h1{margin:0;font-size:26px}
.control p{margin:3px 0 0;color:var(--muted);font-size:14px}
.primary{background:#b34d00;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:800;display:inline-flex;gap:7px;align-items:center;justify-content:center}
.primary:hover{background:#9a4300}
.primary.big{padding:13px 24px;font-size:16px}
.ghost{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 14px;font-weight:700;display:inline-flex;gap:6px;align-items:center}
.link{background:none;border:0;color:var(--brand-d);font-weight:800}
.muted{color:var(--muted);font-size:14px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:0 1px 4px #7a3b000d}
.panel h2{margin:0 0 12px;font-size:18px}
.phead{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}
.phead h2{margin:0}
.cols{display:flex;gap:16px;align-items:flex-start}
.grow{flex:1;min-width:0}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:16px}
.kpis article{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px}
.kpis small{color:var(--muted);font-weight:700}
.kpis b{display:block;font-size:27px;margin:5px 0 2px}
.kpis em{font-style:normal;color:var(--muted);font-size:13px}
.kpis .warn b{color:#c0392b}
.minifloor{display:grid;grid-template-columns:repeat(10,1fr);gap:8px;margin-bottom:12px}
.seat{aspect-ratio:1;border-radius:10px;border:2px solid #cfe3d4;background:#e3f4e8;font-weight:800;color:#205c38;display:grid;place-items:center}
.seat.busy{background:#ffe1c2;border-color:#f2c08a;color:#8a4a00}
.seat.booked{background:#fff3bf;border-color:#ecd97e;color:#7a5c00}
.roomrow{display:flex;gap:9px;flex-wrap:wrap}
.roomchip{border:1px solid var(--line);background:var(--soft);border-radius:11px;padding:9px 13px;text-align:start}
.roomchip small{display:block;color:var(--muted)}
.sessrow{display:flex;justify-content:space-between;align-items:center;width:100%;background:none;border:0;border-bottom:1px solid var(--line);padding:11px 2px;text-align:start}
.who{display:grid;gap:1px}.who small{color:var(--muted)}
.drawer{max-width:980px;margin:0 auto;padding:34px 18px 60px}
.drawer h2{text-align:center;margin-bottom:26px}
.appgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:22px 14px}
.tile{background:none;border:0;display:grid;justify-items:center;gap:9px;font-weight:700;font-size:14px;padding:6px;border-radius:16px}
.tile:hover{background:var(--soft)}
.tile.off{opacity:.4}
.tile small{color:var(--muted)}
.tileicon{width:68px;height:68px;border-radius:18px;color:#fff;display:grid;place-items:center;position:relative;box-shadow:0 6px 16px #0002}
.tileicon i{position:absolute;top:-6px;inset-inline-end:-6px;background:#d92d20;color:#fff;border-radius:99px;font-size:11px;font-weight:800;padding:1px 7px;font-style:normal;border:2px solid var(--bg)}
.appgrid.small{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}
.appgrid.small .tileicon{width:56px;height:56px;border-radius:15px}
.pos{display:flex;gap:16px;align-items:flex-start}
.sessions{width:300px;flex-shrink:0;display:grid;gap:9px}
.sesscard strong,.sessrow strong{white-space:nowrap}.sesscard{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:start;background:var(--soft);border:2px solid transparent;border-radius:13px;padding:12px}
.sesscard.on{border-color:var(--brand);background:var(--card)}
.sesscard.quick{background:none;border-style:dashed;border-color:var(--line)}
.sesscard.quick.on{border-color:var(--brand)}
.line{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 2px;border-bottom:1px solid var(--line)}
.qty{display:inline-flex;align-items:center;gap:9px;font-weight:800}
.qty button{width:28px;height:28px;border-radius:8px;border:1px solid var(--line);background:var(--card);font-weight:800}
.chips{display:flex;gap:7px;flex-wrap:wrap;margin:16px 0 12px}
.chips button{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:6px 14px;font-weight:700;font-size:13px}
.chips button.on{background:#b34d00;color:#fff;border-color:var(--brand)}
.products{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px}
.prod{border:1px solid var(--line);background:var(--soft);border-radius:13px;padding:13px;text-align:start;display:grid;gap:3px}
.prod:hover{border-color:var(--brand)}
.prod small{color:var(--muted)}
.prod strong{color:var(--brand-d)}
.prod:disabled{opacity:.4}
.paybar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:18px;flex-wrap:wrap}
.methods{display:flex;gap:6px;flex-wrap:wrap}
.methods button{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:8px 14px;font-weight:700;font-size:13px}
.methods button.on{background:#2b2118;color:#fff}
.dark .methods button.on{background:#fff;color:#2b2118}
.pill{background:var(--soft);border-radius:99px;padding:4px 11px;font-size:12px;font-weight:700;color:var(--brand-d)}
.badge{background:var(--soft);border-radius:99px;padding:3px 11px;font-size:12px;font-weight:800;white-space:nowrap}
.badge.ok{background:#e3f4e8;color:#1a7f4b}
.badge.bad{background:#fde3e0;color:#c0392b}
table{width:100%;border-collapse:collapse}
th{color:var(--muted);font-size:13px}
th,td{padding:11px 8px;border-bottom:1px solid var(--line);text-align:start}
.apartment{display:grid;grid-template-columns:1.5fr 1fr;gap:16px}
.hall{border:2px solid #e5c9a8;border-radius:16px;padding:16px;background:var(--soft)}
.hall h3{margin:0 0 14px}
.tables{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
.table{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px}
.seat.big{aspect-ratio:auto;padding:12px 4px;display:grid;gap:0}
.seat.big small{font-size:11px;font-weight:700;min-height:14px}
.side-rooms{display:grid;gap:12px;align-content:start}
.room{text-align:start;border:2px solid #e5c9a8;background:var(--soft);border-radius:16px;padding:16px;display:grid;gap:4px;justify-items:start}
.room.busy{background:#ffe9d2}.room.booked{background:#fff6cf}
.room small{color:var(--muted)}
.cafe{display:flex;gap:9px;align-items:center;border:1px dashed var(--line);border-radius:14px;padding:14px;color:var(--muted);font-weight:700}
.legend{margin:0;color:var(--muted);font-size:13px;display:flex;gap:6px;align-items:center}
.legend i{width:13px;height:13px;border-radius:4px;display:inline-block}
.legend .free{background:#e3f4e8;border:1px solid #cfe3d4}.legend .busy{background:#ffe1c2}.legend .booked{background:#fff3bf}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.plan b{font-size:26px}
.plan input{width:100%;margin:8px 0}
input,select{border:1px solid var(--line);background:var(--card);border-radius:10px;padding:10px 12px}
.form{display:grid;gap:14px;max-width:520px}
.form label,.modal label{display:grid;gap:6px;font-weight:700;font-size:14px}
.inlineform{display:flex;gap:9px;margin-top:14px}
.inlineform input{flex:1}
.center{text-align:center}
.qr{display:grid;grid-template-columns:repeat(7,18px);gap:3px;justify-content:center;margin:12px 0}
.qr i{width:18px;height:18px;border-radius:3px;background:var(--soft)}
.qr i.on{background:#2b2118}
.dark .qr i.on{background:#fdf3e7}
.overlay{position:fixed;inset:0;background:#2b160866;z-index:30;display:grid;place-items:center;padding:16px}
.modal{background:var(--card);border-radius:18px;padding:22px;width:min(430px,100%);display:grid;gap:14px;box-shadow:0 24px 60px #0005}
.modal h2{margin:0}
.modalbtns{display:flex;justify-content:flex-end;gap:9px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.mobile{display:none}
.chartbox{direction:ltr;margin:8px 0 14px}
.vhead,.vrow{display:grid;grid-template-columns:1.4fr 1fr .7fr .7fr .8fr;gap:10px;align-items:center;padding:10px 8px}
.vhead{color:var(--muted);font-size:13px;font-weight:700;border-bottom:1px solid var(--line)}
.vscroll{height:340px;overflow:auto}
.vrow{position:absolute;top:0;left:0;right:0;height:52px;border-bottom:1px solid var(--line)}
.err{color:#c0392b;font-weight:700}
:global(.uiswitch){width:46px;height:26px;border-radius:99px;border:1px solid var(--line);background:var(--soft);display:inline-flex;align-items:center;padding:2px;cursor:pointer}
:global(.uiswitch[data-checked]){background:var(--brand)}
:global(.uithumb){width:20px;height:20px;border-radius:50%;background:#fff;display:block;transition:transform .2s}
:global(.uiswitch[data-checked] .uithumb){transform:translateX(-20px)}
[dir=ltr] :global(.uiswitch[data-checked] .uithumb){transform:translateX(20px)}
@media(max-width:820px){
 .crumb,.search{display:none}
 main{padding:16px 13px 92px}
 .kpis{grid-template-columns:1fr 1fr}
 .cols,.pos{flex-direction:column}
 .sessions{width:100%}
 .apartment{grid-template-columns:1fr}
 .minifloor{grid-template-columns:repeat(5,1fr)}
 table{font-size:13px}th,td{padding:9px 5px}
 .uname{max-width:64px} .logout{padding:5px 9px} .hbtn{width:36px;height:36px;flex:none} .logo{flex:none}
 .avatar{display:none}
 .logo{font-size:0;gap:0}
 header{gap:4px;padding:0 8px}
 .kpis{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 .panel{min-width:0;overflow-x:auto}
 .control h1{font-size:22px}
 .mobile{display:flex;position:fixed;bottom:0;left:0;right:0;background:var(--card);border-top:1px solid var(--line);justify-content:space-around;padding:7px 4px calc(7px + env(safe-area-inset-bottom));z-index:20}
 .mobile button{background:none;border:0;display:grid;justify-items:center;gap:2px;color:var(--muted);font-weight:700;padding:4px 10px;border-radius:10px}
 .mobile button.on{color:var(--brand-d)}
 }

/* --- Page transitions (220-320ms) --- */
.view{view-transition-name:page;background:var(--bg);min-height:calc(100vh - 54px)}
header{view-transition-name:app-header}
.mobile{view-transition-name:app-nav}
.vt-fallback{animation:view-in 280ms cubic-bezier(.22,1,.36,1) both}
@keyframes view-in{from{opacity:0;transform:translateX(var(--vt-enter,-28px)) translateY(6px) scale(.994)}to{opacity:1;transform:none}}
/* Modal + notifications */
.overlay{animation:fade-in 200ms ease-out both}
.modal{animation:modal-in 280ms cubic-bezier(.22,1,.36,1) both}
@keyframes fade-in{from{opacity:0}to{opacity:1}}
@keyframes modal-in{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
.notif{animation:notif-in 220ms cubic-bezier(.22,1,.36,1) both;transform-origin:top}
@keyframes notif-in{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}
/* Micro-interactions + theme */
.shell,.panel,.kpis article,.ghost,.prod,.sesscard,.chips button,.methods button{transition:background-color 240ms ease,border-color 240ms ease,color 240ms ease}
.primary,.ghost,.tile,.prod,.seat,.roomchip,.sesscard,.mobile button,.hbtn{transition:transform 160ms ease,background-color 200ms ease,border-color 200ms ease,color 200ms ease,box-shadow 200ms ease}
.primary:active,.ghost:active,.prod:active,.seat:active{transform:scale(.97)}
.tile:hover .tileicon{transform:translateY(-3px) scale(1.04);box-shadow:0 12px 24px #e8730c33}
.tileicon{transition:transform 220ms cubic-bezier(.22,1,.36,1),box-shadow 220ms ease}
.tile:active .tileicon{transform:scale(.94)}
.mobile button.on{transform:translateY(-2px)}
:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
@media(prefers-reduced-motion:reduce){
 *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}
}
</style>
