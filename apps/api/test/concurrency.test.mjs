// Concurrency gate (AGENTS.md 2026-12-24): two simultaneous requests must
// produce exactly one winner and no duplicate side effects. Runs the real
// service SQL against SQLite (same engine family as D1) with a D1-shaped shim.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createWorkspaceService} from '../src/services/d1-workspace-service.mjs';

function makeDb(){
 const sqlite=new DatabaseSync(':memory:');
 for(const f of ['0000_daily_gamora.sql','0001_race_guards.sql','0002_idempotency_fingerprint.sql']){
  const sql=readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8');
  for(const stmt of sql.split('--> statement-breakpoint')) if(stmt.trim())sqlite.exec(stmt);
 }
 const wrap=(sql,args=[])=>({
  bind:(...a)=>wrap(sql,a),
  async run(){const r=sqlite.prepare(sql).run(...args);
   return{success:true,meta:{changes:Number(r.changes)}}},
  async all(){return{results:sqlite.prepare(sql).all(...args).map(r=>({...r}))}},
  async raw(){return sqlite.prepare(sql).all(...args).map(r=>Object.values({...r}))},
  async first(){const r=sqlite.prepare(sql).get(...args);return r?{...r}:null},
  _exec(){const r=sqlite.prepare(sql).run(...args);
   return{success:true,meta:{changes:Number(r.changes)}}},
 });
 return{
  sqlite,
  prepare:sql=>wrap(sql),
  async batch(stmts){sqlite.exec('BEGIN IMMEDIATE');
   try{const out=stmts.map(s=>s._exec());sqlite.exec('COMMIT');return out}
   catch(e){sqlite.exec('ROLLBACK');throw e}},
 };
}
const key=()=>crypto.randomUUID();
const settled=ps=>Promise.allSettled(ps);
const futureDate=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);

test('booking overlap: exactly one of two simultaneous bookings wins',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const input={client:'فريق',placeId:'r3',date:futureDate(2),time:'18:00',hours:2};
 const [a,b]=await settled([
  svc.createBooking('manager',{...input,idempotencyKey:key()}),
  svc.createBooking('manager',{...input,idempotencyKey:key()})]);
 assert.equal([a,b].filter(r=>r.status==='fulfilled').length,1);
 assert.equal([a,b].find(r=>r.status==='rejected').reason.message,'BOOKING_OVERLAP');
 const n=db.sqlite.prepare("SELECT COUNT(*) n FROM bookings WHERE place_id='r3'").get().n;
 assert.equal(n,1);
 // replay with the winner key returns the same booking, no duplicate
 const winner=[a,b].find(r=>r.status==='fulfilled').value;
 const replay=await svc.createBooking('manager',{...input,
  idempotencyKey:db.sqlite.prepare('SELECT idempotency_key k FROM bookings WHERE id=?').get(winner.id).k});
 assert.equal(replay.id,winner.id);
});

test('start session: one open session per place under simultaneity',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const [a,b]=await settled([
  svc.startSession('employee',{placeId:'c10',userName:'أ',idempotencyKey:key()}),
  svc.startSession('employee',{placeId:'c10',userName:'ب',idempotencyKey:key()})]);
 assert.equal([a,b].filter(r=>r.status==='fulfilled').length,1);
 assert.equal([a,b].find(r=>r.status==='rejected').reason.message,'PLACE_BUSY');
 assert.equal(db.sqlite.prepare(
  "SELECT COUNT(*) n FROM work_sessions WHERE place_id='c10' AND status='مفتوحة'").get().n,1);
});

test('double close: one invoice, same invoice returned to both',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.sessions('manager'); // seed
 const [a,b]=await settled([
  svc.closeSession('manager',{id:'s2',method:'كاش',idempotencyKey:key()}),
  svc.closeSession('manager',{id:'s2',method:'كاش',idempotencyKey:key()})]);
 assert.equal(a.status,'fulfilled',a.reason?.stack);assert.equal(b.status,'fulfilled',b.reason?.stack);
 assert.equal(a.value.id,b.value.id);
 assert.equal(db.sqlite.prepare(
  "SELECT COUNT(*) n FROM invoices WHERE session_id='s2' AND kind='close'").get().n,1);
});

test('addItem vs close: item fully included or rejected, never lost/duplicated',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const s=await svc.startSession('manager',{placeId:'c11',userName:'زائر',idempotencyKey:key()});
 const stockBefore=(await svc.products('manager')).find(p=>p.id==='p1').stock;
 const [add,close]=await settled([
  svc.addItem('manager',{sessionId:s.id,productId:'p1',qty:1,idempotencyKey:key()}),
  svc.closeSession('manager',{id:s.id,method:'كاش',idempotencyKey:key()})]);
 assert.equal(close.status,'fulfilled');
 const stockAfter=(await svc.products('manager')).find(p=>p.id==='p1').stock;
 if(add.status==='fulfilled'){
  assert.equal(close.value.products,15);
  assert.equal(stockAfter,stockBefore-1);
 }else{
  assert.equal(add.reason.message,'SESSION_CLOSED');
  assert.equal(close.value.products,0);
  assert.equal(stockAfter,stockBefore);
 }
 assert.equal(db.sqlite.prepare(
  "SELECT COUNT(*) n FROM invoices WHERE session_id=? AND kind='close'").get(s.id).n,1);
 // adding to a closed session always rejects
 await assert.rejects(
  svc.addItem('manager',{sessionId:s.id,productId:'p1',qty:1,idempotencyKey:key()}),
  /SESSION_CLOSED/);
});

test('quick sale of last unit: one wins, stock never negative, replay safe',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.products('manager'); // seed
 db.sqlite.prepare("UPDATE products SET stock=1 WHERE id='p10'").run();
 const k1=key(),k2=key();
 const [a,b]=await settled([
  svc.quickSale('employee',{items:[{productId:'p10',qty:1}],method:'كاش',idempotencyKey:k1}),
  svc.quickSale('employee',{items:[{productId:'p10',qty:1}],method:'كاش',idempotencyKey:k2})]);
 assert.equal([a,b].filter(r=>r.status==='fulfilled').length,1);
 assert.equal([a,b].find(r=>r.status==='rejected').reason.message,'OUT_OF_STOCK');
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p10'").get().stock,0);
 assert.equal(db.sqlite.prepare(
  "SELECT COUNT(*) n FROM invoices WHERE kind='quick' AND idempotency_key IN (?,?)").get(k1,k2).n,1);
 const winnerKey=a.status==='fulfilled'?k1:k2;
 const replay=await svc.quickSale('employee',
  {items:[{productId:'p10',qty:1}],method:'كاش',idempotencyKey:winnerKey});
 assert.equal(replay.id,[a,b].find(r=>r.status==='fulfilled').value.id);
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p10'").get().stock,0);
 // oversell attempt changes nothing
 await assert.rejects(svc.quickSale('manager',
  {items:[{productId:'p0',qty:999}],method:'كاش',idempotencyKey:key()}),/OUT_OF_STOCK/);
});

test('credit close: debt increases exactly once under double close',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.sessions('manager');
 const before=(await svc.clients('manager')).find(c=>c.id==='2').debt;
 const [a,b]=await settled([
  svc.closeSession('manager',{id:'s3',method:'آجل',idempotencyKey:key()}),
  svc.closeSession('manager',{id:'s3',method:'آجل',idempotencyKey:key()})]);
 assert.equal(a.value.id,b.value.id);
 const after=(await svc.clients('manager')).find(c=>c.id==='2').debt;
 assert.equal(after,before+a.value.total);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM debt_ledger').get().n,1);
 // guest credit is rejected
 const s=await svc.startSession('manager',{placeId:'c12',userName:'زائر',idempotencyKey:key()});
 await assert.rejects(
  svc.closeSession('manager',{id:s.id,method:'آجل',idempotencyKey:key()}),
  /CREDIT_REGISTERED_ONLY/);
});

test('subscription: same key duplicates nothing, overlap rejected',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.clients('manager');
 const k=key();
 const [a,b]=await settled([
  svc.sellSubscription('manager',{plan:'شهري',clientId:'1',method:'كاش',idempotencyKey:k}),
  svc.sellSubscription('manager',{plan:'شهري',clientId:'1',method:'كاش',idempotencyKey:k})]);
 assert.equal(a.status,'fulfilled',a.reason?.stack);assert.equal(b.status,'fulfilled',b.reason?.stack);
 assert.equal(a.value.id,b.value.id);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM subscriptions').get().n,1);
 assert.equal(db.sqlite.prepare(
  "SELECT COUNT(*) n FROM invoices WHERE kind='subscription'").get().n,1);
 await assert.rejects(svc.sellSubscription('manager',
  {plan:'أسبوعي',clientId:'1',method:'كاش',idempotencyKey:key()}),/SUBSCRIPTION_OVERLAP/);
});

test('RBAC: employee cannot read/write expenses, manager can',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await assert.rejects(svc.expenses('employee'),/FORBIDDEN/);
 await assert.rejects(svc.addExpense('employee',
  {title:'x',category:'مشتريات',amount:10,idempotencyKey:key()}),/FORBIDDEN/);
 await assert.rejects(svc.adjustStock('employee',{productId:'p0',delta:1}),/FORBIDDEN/);
 const e=await svc.addExpense('manager',
  {title:'بن',category:'مشتريات',amount:100,idempotencyKey:key()});
 assert.equal(e.amount,100);
});

test('auth fails closed: no session and role header both get 401, signup closed',async()=>{
 const db=makeDb();
 const {default:app}=await import('../src/index.mjs');
 const env={DB:db,BETTER_AUTH_SECRET:'test-secret-at-least-32-chars-long!!'};
 const rpc=await app.request('http://x/rpc/dashboard',{method:'POST',
  headers:{'content-type':'application/json'},body:'{}'},env);
 assert.equal(rpc.status,401);
 const header=await app.request('http://x/rpc/dashboard',{method:'POST',
  headers:{'content-type':'application/json','x-masaha-role':'manager'},body:'{}'},env);
 assert.equal(header.status,401);
 const signup=await app.request('http://x/api/auth/sign-up/email',{method:'POST',
  headers:{'content-type':'application/json'},
  body:JSON.stringify({name:'x',email:'x@x.com',password:'password123'})},env);
 assert.equal(signup.status,403);
 const status=await (await app.request('http://x/api/setup/status',{},env)).json();
 assert.equal(status.needsSetup,true);
});

// --- Extended gate (2026-12-25): retry-storm, lost-response replay,
// payload-bound keys, failure must not burn a key, stale conflicts. ---

test('retry-storm addItem: 20 concurrent + 20 sequential same key = qty 1, no false OUT_OF_STOCK',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const s=await svc.startSession('manager',{placeId:'c13',userName:'زائر',idempotencyKey:key()});
 db.sqlite.prepare("UPDATE products SET stock=1 WHERE id='p2'").run();
 const k=key();
 const results=await settled(Array.from({length:20},()=>
  svc.addItem('employee',{sessionId:s.id,productId:'p2',qty:1,idempotencyKey:k})));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,20,
  results.find(r=>r.status==='rejected')?.reason?.stack);
 for(let i=0;i<20;i++)
  await svc.addItem('employee',{sessionId:s.id,productId:'p2',qty:1,idempotencyKey:k});
 const view=(await svc.sessions('manager')).find(x=>x.id===s.id);
 assert.equal(view.items.find(i=>i.productId==='p2').qty,1);
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p2'").get().stock,0);
 // same key, different payload => conflict, no effect
 await assert.rejects(svc.addItem('employee',
  {sessionId:s.id,productId:'p2',qty:2,idempotencyKey:k}),/IDEMPOTENCY_CONFLICT/);
 await assert.rejects(svc.addItem('employee',
  {sessionId:s.id,productId:'p1',qty:1,idempotencyKey:k}),/IDEMPOTENCY_CONFLICT/);
});

test('addItem failure does not burn key: out of stock, restock, same key adds',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const s=await svc.startSession('manager',{placeId:'c14',userName:'زائر',idempotencyKey:key()});
 db.sqlite.prepare("UPDATE products SET stock=0 WHERE id='p10'").run();
 const k=key();
 await assert.rejects(svc.addItem('employee',
  {sessionId:s.id,productId:'p10',qty:1,idempotencyKey:k}),/OUT_OF_STOCK/);
 assert.equal(db.sqlite.prepare(
  'SELECT COUNT(*) n FROM processed_ops WHERE idempotency_key=?').get(k).n,0);
 await svc.adjustStock('manager',{productId:'p10',delta:3,idempotencyKey:key()});
 const view=await svc.addItem('employee',
  {sessionId:s.id,productId:'p10',qty:1,idempotencyKey:k});
 assert.equal(view.items.find(i=>i.productId==='p10').qty,1);
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p10'").get().stock,2);
});

test('payload-bound keys: replay with different payload is 409 across operations',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.products('manager'); // seed
 // quickSale
 const kq=key();
 const inv=await svc.quickSale('employee',
  {items:[{productId:'p0',qty:1}],method:'كاش',idempotencyKey:kq});
 const replay=await svc.quickSale('employee',
  {items:[{productId:'p0',qty:1}],method:'كاش',idempotencyKey:kq});
 assert.equal(replay.id,inv.id);
 await assert.rejects(svc.quickSale('employee',
  {items:[{productId:'p0',qty:1},{productId:'p1',qty:1}],method:'كاش',idempotencyKey:kq}),
  /IDEMPOTENCY_CONFLICT/);
 assert.equal(db.sqlite.prepare(
  'SELECT COUNT(*) n FROM invoices WHERE idempotency_key=?').get(kq).n,1);
 // expense
 const ke=key();
 await svc.addExpense('manager',{title:'بن',category:'مشتريات',amount:100,idempotencyKey:ke});
 await assert.rejects(svc.addExpense('manager',
  {title:'بن',category:'مشتريات',amount:200,idempotencyKey:ke}),/IDEMPOTENCY_CONFLICT/);
 assert.equal(db.sqlite.prepare(
  'SELECT COUNT(*) n FROM expenses WHERE idempotency_key=?').get(ke).n,1);
 // booking: overlap failure does not burn the key, changed retry succeeds
 const kb=key(),date=futureDate(3);
 await svc.createBooking('manager',
  {client:'أ',placeId:'r3',date,time:'18:00',hours:2,idempotencyKey:key()});
 await assert.rejects(svc.createBooking('manager',
  {client:'ب',placeId:'r3',date,time:'19:00',hours:1,idempotencyKey:kb}),/BOOKING_OVERLAP/);
 const moved=await svc.createBooking('manager',
  {client:'ب',placeId:'r3',date,time:'21:00',hours:1,idempotencyKey:kb});
 assert.ok(moved.id);
 await assert.rejects(svc.createBooking('manager',
  {client:'ب',placeId:'r3',date,time:'21:00',hours:2,idempotencyKey:kb}),/IDEMPOTENCY_CONFLICT/);
 // startSession / addClient / sellSubscription / adjustStock
 const ks=key();
 await svc.startSession('employee',{placeId:'c15',userName:'أ',idempotencyKey:ks});
 await assert.rejects(svc.startSession('employee',
  {placeId:'c16',userName:'أ',idempotencyKey:ks}),/IDEMPOTENCY_CONFLICT/);
 const kc=key();
 await svc.addClient('manager',{name:'عميل',phone:'01099999999',idempotencyKey:kc});
 await assert.rejects(svc.addClient('manager',
  {name:'عميل تاني',phone:'01099999999',idempotencyKey:kc}),/IDEMPOTENCY_CONFLICT/);
 const ksub=key();
 await svc.sellSubscription('manager',{plan:'أسبوعي',clientId:'1',method:'كاش',idempotencyKey:ksub});
 await assert.rejects(svc.sellSubscription('manager',
  {plan:'شهري',clientId:'1',method:'كاش',idempotencyKey:ksub}),/IDEMPOTENCY_CONFLICT/);
 const kst=key(),stockBefore=db.sqlite.prepare("SELECT stock FROM products WHERE id='p0'").get().stock;
 await svc.adjustStock('manager',{productId:'p0',delta:5,idempotencyKey:kst});
 await svc.adjustStock('manager',{productId:'p0',delta:5,idempotencyKey:kst}); // replay: once
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p0'").get().stock,stockBefore+5);
 await assert.rejects(svc.adjustStock('manager',
  {productId:'p0',delta:1,idempotencyKey:kst}),/IDEMPOTENCY_CONFLICT/);
 // missing keys are rejected, never silently invented
 await assert.rejects(svc.quickSale('employee',
  {items:[{productId:'p0',qty:1}],method:'كاش'}),/BAD_IDEMPOTENCY_KEY/);
 await assert.rejects(svc.adjustStock('manager',{productId:'p0',delta:1}),
  /BAD_IDEMPOTENCY_KEY/);
});

test('concurrent same key, two payloads: one payload wins, the other is 409',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.products('manager');
 const k=key(),s0=db.sqlite.prepare("SELECT stock FROM products WHERE id='p0'").get().stock,
  s1=db.sqlite.prepare("SELECT stock FROM products WHERE id='p1'").get().stock;
 const results=await settled([
  ...Array.from({length:10},()=>svc.quickSale('employee',
   {items:[{productId:'p0',qty:1}],method:'كاش',idempotencyKey:k})),
  ...Array.from({length:10},()=>svc.quickSale('employee',
   {items:[{productId:'p1',qty:1}],method:'كاش',idempotencyKey:k}))]);
 const ok=results.filter(r=>r.status==='fulfilled');
 const bad=results.filter(r=>r.status==='rejected');
 assert.equal(ok.length,10);assert.equal(bad.length,10);
 assert.ok(bad.every(r=>r.reason.message==='IDEMPOTENCY_CONFLICT'));
 assert.equal(new Set(ok.map(r=>r.value.id)).size,1);
 assert.equal(db.sqlite.prepare(
  'SELECT COUNT(*) n FROM invoices WHERE idempotency_key=?').get(k).n,1);
 const d0=s0-db.sqlite.prepare("SELECT stock FROM products WHERE id='p0'").get().stock;
 const d1=s1-db.sqlite.prepare("SELECT stock FROM products WHERE id='p1'").get().stock;
 assert.equal(d0+d1,1);
});

test('cash vs deferred close: loser gets conflict, debt matches winner only',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 await svc.sessions('manager'); // seed: s3 = client 2
 const before=(await svc.clients('manager')).find(c=>c.id==='2').debt;
 const [a,b]=await settled([
  svc.closeSession('manager',{id:'s3',method:'كاش',idempotencyKey:key()}),
  svc.closeSession('manager',{id:'s3',method:'آجل',idempotencyKey:key()})]);
 const winner=[a,b].find(r=>r.status==='fulfilled');
 const loser=[a,b].find(r=>r.status==='rejected');
 assert.ok(winner&&loser,'exactly one close wins');
 assert.equal(loser.reason.message,'CLOSE_METHOD_CONFLICT');
 const inv=db.sqlite.prepare(
  "SELECT * FROM invoices WHERE session_id='s3' AND kind='close'").get();
 assert.equal(inv.method,winner.value.method);
 const after=(await svc.clients('manager')).find(c=>c.id==='2').debt;
 assert.equal(after,before+(inv.method==='آجل'?inv.total:0));
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM debt_ledger').get().n,
  inv.method==='آجل'?1:0);
 // stale replay: same method returns the invoice, other method conflicts
 const again=await svc.closeSession('manager',
  {id:'s3',method:inv.method,idempotencyKey:key()});
 assert.equal(again.id,inv.id);
 await assert.rejects(svc.closeSession('manager',
  {id:'s3',method:inv.method==='آجل'?'كاش':'آجل',idempotencyKey:key()}),
  /CLOSE_METHOD_CONFLICT/);
});

test('stale replay after close: addItem/startSession reject, stock untouched',async()=>{
 const db=makeDb(),svc=createWorkspaceService(db);
 const kStart=key();
 const s=await svc.startSession('manager',
  {placeId:'c17',userName:'زائر',idempotencyKey:kStart});
 const kAdd=key();
 await svc.addItem('manager',{sessionId:s.id,productId:'p1',qty:1,idempotencyKey:kAdd});
 await svc.closeSession('manager',{id:s.id,method:'كاش',idempotencyKey:key()});
 const stock=db.sqlite.prepare("SELECT stock FROM products WHERE id='p1'").get().stock;
 await assert.rejects(svc.addItem('manager',
  {sessionId:s.id,productId:'p1',qty:1,idempotencyKey:kAdd}),/SESSION_CLOSED/);
 await assert.rejects(svc.startSession('manager',
  {placeId:'c17',userName:'زائر',idempotencyKey:kStart}),/SESSION_CLOSED/);
 assert.equal(db.sqlite.prepare("SELECT stock FROM products WHERE id='p1'").get().stock,stock);
});

test('bootstrap: late completion after reclaim cannot create a second manager',async()=>{
 const db=makeDb();
 const {finalizeSetup}=await import('../src/index.mjs');
 const now=Date.now();
 for(const [id,email] of [['u1','a@x.com'],['u2','b@x.com']])
  db.sqlite.prepare(`INSERT INTO user(id,name,email,email_verified,role,created_at,updated_at)
   VALUES(?, 'x', ?, 0, 'employee', ?, ?)`).run(id,email,now,now);
 // claim was reclaimed by tokenB after tokenA went stale
 db.sqlite.prepare('INSERT INTO setup_claim(id,token,claimed_at) VALUES(1,?,?)')
  .run('tokenB',now);
 assert.equal(await finalizeSetup(db,'tokenA','u1'),false); // late loser
 assert.equal(await finalizeSetup(db,'tokenB','u2'),true);
 const users=db.sqlite.prepare('SELECT id,role FROM user').all();
 assert.deepEqual(users.map(u=>({...u})),[{id:'u2',role:'manager'}]); // orphan purged
});

test('bootstrap: orphan employee from a crash does not brick setup; HTTP replay is 409',async()=>{
 const db=makeDb();
 const {default:app}=await import('../src/index.mjs');
 const env={DB:db,BETTER_AUTH_SECRET:'test-secret-at-least-32-chars-long!!'};
 const now=Date.now();
 db.sqlite.prepare(`INSERT INTO user(id,name,email,email_verified,role,created_at,updated_at)
  VALUES('orphan','زياد','boss@x.com',0,'employee',?,?)`).run(now,now);
 db.sqlite.prepare('INSERT INTO setup_claim(id,token,claimed_at) VALUES(1,?,?)')
  .run('stale-token',now-11*60000);
 const status=await (await app.request('http://x/api/setup/status',{},env)).json();
 assert.equal(status.needsSetup,true); // no manager yet, orphan does not close setup
 const setup=await app.request('http://x/api/setup',{method:'POST',
  headers:{'content-type':'application/json',origin:'https://masaha-workspace.pages.dev'},
  body:JSON.stringify({name:'زياد',email:'boss@x.com',password:'password123'})},env);
 assert.equal(setup.status,200,await setup.clone().text());
 const users=db.sqlite.prepare('SELECT email,role FROM user').all();
 assert.deepEqual(users.map(u=>({...u})),[{email:'boss@x.com',role:'manager'}]);
 const again=await app.request('http://x/api/setup',{method:'POST',
  headers:{'content-type':'application/json'},
  body:JSON.stringify({name:'تاني',email:'two@x.com',password:'password123'})},env);
 assert.equal(again.status,403); // setup permanently closed once a manager exists
 // sign in and prove payload-bound replay at the HTTP layer: 200 then 409
 const signin=await app.request('http://x/api/auth/sign-in/email',{method:'POST',
  headers:{'content-type':'application/json',origin:'https://masaha-workspace.pages.dev'},
  body:JSON.stringify({email:'boss@x.com',password:'password123'})},env);
 assert.equal(signin.status,200,await signin.clone().text());
 const cookie=(signin.headers.get('set-cookie')||'').split(';')[0];
 assert.ok(cookie.includes('='));
 const rpc=(path,input)=>app.request('http://x/rpc/'+path,{method:'POST',
  headers:{'content-type':'application/json',cookie,
   origin:'https://masaha-workspace.pages.dev'},
  body:JSON.stringify({json:input})},env);
 await rpc('products',{}); // seed
 const k=key();
 const sale=await rpc('quickSale',
  {items:[{productId:'p0',qty:1}],method:'كاش',idempotencyKey:k});
 assert.equal(sale.status,200,await sale.clone().text());
 const replay=await rpc('quickSale',
  {items:[{productId:'p0',qty:1}],method:'كاش',idempotencyKey:k});
 assert.equal(replay.status,200);
 const conflict=await rpc('quickSale',
  {items:[{productId:'p1',qty:1}],method:'كاش',idempotencyKey:k});
 assert.equal(conflict.status,409,await conflict.clone().text());
});
