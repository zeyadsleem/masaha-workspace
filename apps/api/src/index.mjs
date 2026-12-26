// API adapter (onion outer): Hono + oRPC. Business logic lives in services over
// D1 (no business state in Worker memory), rules in @masaha/domain.
// Auth fails closed: RPC needs a verified Better Auth session with a known role.
// There is no default manager and no client-supplied role header.
import {Hono} from 'hono';import {cors} from 'hono/cors';import {secureHeaders} from 'hono/secure-headers';
import {implement,ORPCError} from '@orpc/server';import {RPCHandler} from '@orpc/server/fetch';
import {contract} from '@masaha/contracts';
import {createWorkspaceService,Forbidden} from './services/d1-workspace-service.mjs';
import {createAuth,sessionUser,TRUSTED_ORIGINS} from './infrastructure/auth.mjs';

const ERRORS={
 BOOKING_OVERLAP:'المكان محجوز في الوقت ده',PLACE_BUSY:'المكان مشغول دلوقتي',
 PLACE_NOT_FOUND:'المكان مش موجود',CLIENT_NOT_FOUND:'العميل مش موجود',
 SESSION_CLOSED:'الجلسة مقفولة',OUT_OF_STOCK:'المخزون مش مكفي',
 CREDIT_REGISTERED_ONLY:'الآجل للعملاء المسجلين بس',SUBSCRIPTION_OVERLAP:'العميل عنده اشتراك شغال',
 BAD_HOURS:'عدد الساعات غير صحيح',BAD_TIME:'الوقت غير صحيح',BAD_QTY:'الكمية غير صحيحة',
 BAD_METHOD:'طريقة دفع غير صحيحة',BAD_PLAN:'باقة غير صحيحة',BAD_CLIENT:'اسم العميل مطلوب',
 BAD_ITEMS:'اختار منتج واحد على الأقل',BAD_AMOUNT:'المبلغ غير صحيح',
 ITEM_NOT_FOUND:'المنتج مش على الجلسة',NOT_FOUND:'مش موجود',CLIENT_EXISTS:'العميل مسجل قبل كده',
 IDEMPOTENCY_CONFLICT:'العملية دي اتسجلت قبل كده بمحتوى مختلف، راجع الفواتير قبل ما تكررها',
 CLOSE_METHOD_CONFLICT:'الجلسة اتقفلت بطريقة دفع مختلفة، راجع الفاتورة',
 BAD_IDEMPOTENCY_KEY:'طلب ناقص، حدّث الصفحة وجرّب تاني',
};
const CONFLICTS=new Set(['IDEMPOTENCY_CONFLICT','CLOSE_METHOD_CONFLICT']);
const os=implement(contract).$context();
const wrap=fn=>async({input,context})=>{
 const svc=createWorkspaceService(context.db);
 try{return await fn(svc,context.role,input)}catch(e){
  if(e instanceof Forbidden)throw new ORPCError('FORBIDDEN',{message:'الدور ده مالوش صلاحية'});
  if(CONFLICTS.has(e.message))throw new ORPCError('CONFLICT',{message:ERRORS[e.message]});
  throw new ORPCError('BAD_REQUEST',{message:ERRORS[e.message]||e.message,code:e.message});
 }};
const router=os.router({
 health:os.health.handler(wrap(s=>s.health())),
 dashboard:os.dashboard.handler(wrap((s,r)=>s.dashboard(r))),
 places:os.places.handler(wrap((s,r)=>s.places(r))),
 products:os.products.handler(wrap((s,r)=>s.products(r))),
 clients:os.clients.handler(wrap((s,r)=>s.clients(r))),
 bookings:os.bookings.handler(wrap((s,r)=>s.bookings(r))),
 invoices:os.invoices.handler(wrap((s,r)=>s.invoices(r))),
 subscriptions:os.subscriptions.handler(wrap((s,r)=>s.subscriptions(r))),
 expenses:os.expenses.handler(wrap((s,r)=>s.expenses(r))),
 sessions:os.sessions.handler(wrap((s,r)=>s.sessions(r))),
 createBooking:os.createBooking.handler(wrap((s,r,i)=>s.createBooking(r,i))),
 confirmBooking:os.confirmBooking.handler(wrap((s,r,i)=>s.confirmBooking(r,i))),
 startSession:os.startSession.handler(wrap((s,r,i)=>s.startSession(r,i))),
 addItem:os.addItem.handler(wrap((s,r,i)=>s.addItem(r,i))),
 closeSession:os.closeSession.handler(wrap((s,r,i)=>s.closeSession(r,i))),
 quickSale:os.quickSale.handler(wrap((s,r,i)=>s.quickSale(r,i))),
 sellSubscription:os.sellSubscription.handler(wrap((s,r,i)=>s.sellSubscription(r,i))),
 addClient:os.addClient.handler(wrap((s,r,i)=>s.addClient(r,i))),
 adjustStock:os.adjustStock.handler(wrap((s,r,i)=>s.adjustStock(r,i))),
 addExpense:os.addExpense.handler(wrap((s,r,i)=>s.addExpense(r,i))),
});
const app=new Hono();
app.use('*',secureHeaders());
app.use('*',cors({origin:TRUSTED_ORIGINS,credentials:true}));
app.get('/',c=>c.json({service:'masaha-api',rpc:'/rpc',auth:'/api/auth/*',
 stack:'Hono+oRPC onion, Better Auth+RBAC fail-closed, D1 guarded SQL'}));
app.get('/health',c=>c.json({ok:true,service:'masaha-api'}));

// First-manager bootstrap. Setup is closed by the existence of a manager, not
// by any user row: a crash between account creation and promotion leaves an
// orphan employee, and that must not brick setup forever. Promotion is
// conditional on still owning the claim token inside the same atomic batch
// that completes the claim and purges orphan pre-manager accounts, so a late
// completion after a stale-claim reclaim can never create a second manager.
export async function finalizeSetup(db,token,userId){
 const won=`EXISTS(SELECT 1 FROM setup_claim WHERE id=1 AND token=? AND user_id=?)`;
 const results=await db.batch([
  db.prepare(`UPDATE user SET role='manager' WHERE id=?
   AND EXISTS(SELECT 1 FROM setup_claim WHERE id=1 AND token=? AND user_id IS NULL)`)
   .bind(userId,token),
  db.prepare(`UPDATE setup_claim SET user_id=? WHERE id=1 AND token=?
   AND user_id IS NULL AND changes()=1`).bind(userId,token),
  db.prepare(`DELETE FROM session WHERE user_id<>? AND ${won}`).bind(userId,token,userId),
  db.prepare(`DELETE FROM account WHERE user_id<>? AND ${won}`).bind(userId,token,userId),
  db.prepare(`DELETE FROM user WHERE id<>? AND role<>'manager' AND ${won}`)
   .bind(userId,token,userId),
 ]);
 return (results[1]?.meta?.changes??results[1]?.changes??0)===1;
}
export async function discardSetupUser(db,userId){
 await db.batch([
  db.prepare('DELETE FROM session WHERE user_id=?').bind(userId),
  db.prepare('DELETE FROM account WHERE user_id=?').bind(userId),
  db.prepare("DELETE FROM user WHERE id=? AND role<>'manager'").bind(userId),
 ]);
}
const managerCount=async db=>
 (await db.prepare("SELECT COUNT(*) AS n FROM user WHERE role='manager'").first()).n;
app.get('/api/setup/status',async c=>{
 if(!c.env?.DB)return c.json({needsSetup:false,configured:false});
 return c.json({needsSetup:(await managerCount(c.env.DB))===0,
  configured:!!c.env.BETTER_AUTH_SECRET});
});
app.post('/api/setup',async c=>{
 const auth=createAuth(c.env);
 if(!auth)return c.json({error:'auth_not_configured'},501);
 const {name,email,password}=await c.req.json().catch(()=>({}));
 if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email||'')||String(password||'').length<8)
  return c.json({error:'بيانات غير صحيحة، وكلمة السر 8 حروف على الأقل'},400);
 if((await managerCount(c.env.DB))>0)
  return c.json({error:'الإعداد الأول اتعمل قبل كده'},403);
 const token=crypto.randomUUID(),now=Date.now();
 let claim=await c.env.DB.prepare(
  'INSERT OR IGNORE INTO setup_claim(id,token,claimed_at) VALUES(1,?,?)').bind(token,now).run();
 if(!claim.meta.changes){
  // Reclaim only a stale, never-completed claim (crash during first setup).
  claim=await c.env.DB.prepare(
   'UPDATE setup_claim SET token=?,claimed_at=? WHERE id=1 AND user_id IS NULL AND claimed_at<?')
   .bind(token,now,now-10*60000).run();
  if(!claim.meta.changes)return c.json({error:'الإعداد الأول جارٍ أو اتعمل قبل كده'},403);
 }
 const signUp=()=>auth.api.signUpEmail({body:{name,email,password},
  headers:new Headers({origin:TRUSTED_ORIGINS[0]})});
 try{
  const attempt=async()=>{try{return (await signUp())?.user?.id||null}catch{return null}};
  let userId=await attempt();
  if(!userId){
   // A crashed earlier attempt may have created this email as an orphan
   // employee. Pre-manager, only setup attempts can create users (public
   // signup is closed, employees need a manager), so discarding the orphan
   // and retrying once is safe and un-bricks the same email.
   const orphan=await c.env.DB.prepare(
    "SELECT id FROM user WHERE email=? AND role<>'manager'").bind(email).first();
   if(orphan&&(await managerCount(c.env.DB))===0){
    await discardSetupUser(c.env.DB,orphan.id);
    userId=await attempt();
   }
  }
  if(!userId)throw new Error('signup_failed');
  if(!(await finalizeSetup(c.env.DB,token,userId))){
   await discardSetupUser(c.env.DB,userId); // lost the claim: no second manager, no orphan
   return c.json({error:'الإعداد الأول جارٍ أو اتعمل قبل كده'},403);
  }
  return c.json({ok:true,role:'manager'});
 }catch(e){
  await c.env.DB.prepare('DELETE FROM setup_claim WHERE id=1 AND token=? AND user_id IS NULL')
   .bind(token).run();
  return c.json({error:'معرفناش نعمل حساب المدير، جرّب تاني'},400);
 }
});
app.post('/api/employees',async c=>{
 const user=await sessionUser(c.env,c.req.raw.headers);
 if(!user)return c.json({error:'unauthorized'},401);
 if(user.role!=='manager')return c.json({error:'forbidden'},403);
 const auth=createAuth(c.env);
 const {name,email,password}=await c.req.json().catch(()=>({}));
 if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email||'')||String(password||'').length<8)
  return c.json({error:'بيانات غير صحيحة، وكلمة السر 8 حروف على الأقل'},400);
 try{
  const res=await auth.api.signUpEmail({body:{name,email,password},
   headers:new Headers({origin:TRUSTED_ORIGINS[0]})});
  if(!res?.user?.id)throw new Error('signup_failed');
  await c.env.DB.prepare("UPDATE user SET role='employee' WHERE id=?").bind(res.user.id).run();
  return c.json({ok:true,role:'employee'});
 }catch{return c.json({error:'معرفناش نعمل حساب الموظف (الإيميل ممكن يكون مسجل)'},400)}
});
app.all('/api/auth/*',c=>{
 if(c.req.method==='POST'&&new URL(c.req.url).pathname.endsWith('/sign-up/email'))
  return c.json({error:'التسجيل مقفول، المدير بس اللي يعمل حسابات'},403);
 const auth=createAuth(c.env);
 if(!auth)return c.json({error:'auth_not_configured'},501);
 return auth.handler(c.req.raw);
});
const handler=new RPCHandler(router);
app.all('/rpc/*',async c=>{
 const path=new URL(c.req.url).pathname;
 if(!c.env?.DB)return c.json({error:'db_not_bound'},501);
 let role=null;
 if(path==='/rpc/health'){role='employee'}
 else{
  const user=await sessionUser(c.env,c.req.raw.headers);
  if(!user)return c.json({error:'unauthorized'},401);
  role=user.role;
 }
 const {response}=await handler.handle(c.req.raw,{prefix:'/rpc',context:{role,db:c.env.DB}});
 return response??c.text('Not found',404);
});
export default app;
