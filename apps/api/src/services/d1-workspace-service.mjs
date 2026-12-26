// Application services (onion middle): use-cases over D1.
// Concurrency rules (AGENTS.md 2026-12-24): no read-then-write guards for scarce
// resources. Every claim is a conditional SQL statement, multi-write operations run
// in one D1 batch chained on changes(), counters move by atomic delta inside SQL,
// and retryable mutations carry idempotency keys with unique constraints.
import {can,PLANS} from '@masaha/domain';
export class Forbidden extends Error{constructor(action){super('FORBIDDEN:'+action);this.code='FORBIDDEN'}}
const uid=p=>p+crypto.randomUUID();
// Idempotency keys are mandatory on mutations (AGENTS.md): silently inventing
// one server-side would make a lost-response retry a second effect.
const keyOf=i=>{const k=i?.idempotencyKey;
 if(typeof k!=='string'||!/^[A-Za-z0-9-]{8,80}$/.test(k))throw new Error('BAD_IDEMPOTENCY_KEY');
 return k};
// Payload fingerprint: a key is bound to the exact normalized payload it first
// succeeded with. Same key + different payload is a 409, never a silent replay
// of the old result.
const fingerprint=async payload=>{
 const canon=v=>Array.isArray(v)?v.map(canon)
  :v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
 const buf=await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(JSON.stringify(canon(payload))));
 return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')};
// The claim row (processed_ops) is inserted as the first statement of the same
// atomic batch as the effect, conditional on the success preconditions, so a
// failed operation (out of stock, overlap, busy place) never burns the key and
// a retry after restocking/replanning executes for real. result_id carries a
// per-attempt token: dependent statements guard on it, so only the batch that
// actually inserted the claim applies effects; a concurrent replay (same key)
// or conflict (same key, other payload) applies nothing.
const TOKEN_GUARD='EXISTS(SELECT 1 FROM processed_ops WHERE idempotency_key=? AND result_id=?)';
const METHODS=['كاش','إنستاباي','فودافون كاش','آجل'];
// Africa/Cairo wall-clock helpers (booking date/time are Cairo local).
const cairoFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function cairoParts(ts){const p={};for(const x of cairoFmt.formatToParts(new Date(ts)))p[x.type]=+x.value;return p}
function cairoOffset(ts){const p=cairoParts(ts);return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(ts/60000)*60000}
function cairoToUtc(y,mo,d,h,mi){const guess=Date.UTC(y,mo-1,d,h,mi);return guess-cairoOffset(guess)}
function cairoDayStart(ts){const p=cairoParts(ts);return cairoToUtc(p.year,p.month,p.day,0,0)}
function parseBookingStart(date,time,now){
 const m=/^(\d{1,2}):(\d{2})$/.exec(String(time||''));if(!m)throw new Error('BAD_TIME');
 const hh=+m[1],mi=+m[2];if(hh>23||mi>59)throw new Error('BAD_TIME');
 let y,mo,d;const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date||''));
 if(iso){y=+iso[1];mo=+iso[2];d=+iso[3]}
 else{const p=cairoParts(now);const base=Date.UTC(p.year,p.month-1,p.day)+(date==='بكرة'||date==='غدًا'?86400000:0);
  const b=new Date(base);y=b.getUTCFullYear();mo=b.getUTCMonth()+1;d=b.getUTCDate()}
 return cairoToUtc(y,mo,d,hh,mi);
}
const fmtTime=ts=>{const p=cairoParts(ts);return String(p.hour).padStart(2,'0')+':'+String(p.minute).padStart(2,'0')};
const fmtDate=(ts,now)=>{const p=cairoParts(ts),t=cairoParts(now);
 return p.year===t.year&&p.month===t.month&&p.day===t.day?'اليوم':`${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`};

export function createWorkspaceService(db){
 if(!db)throw new Error('DB_NOT_BOUND');
 const all=async(sql,...bind)=>{const r=await db.prepare(sql).bind(...bind).all();return r.results};
 const first=async(sql,...bind)=>db.prepare(sql).bind(...bind).first();
 const guard=(role,action)=>{if(!can(role,action))throw new Forbidden(action)};
 const claimStmt=(key,kind,fp,token,condition='1=1',binds=[])=>db.prepare(
  `INSERT INTO processed_ops(idempotency_key,kind,created_at,fingerprint,result_id)
   SELECT ?,?,?,?,? WHERE ${condition}
   ON CONFLICT(idempotency_key) DO NOTHING`).bind(key,kind,Date.now(),fp,token,...binds);
 // Returns the prior claim row, or throws IDEMPOTENCY_CONFLICT when the key was
 // already spent on a different operation/payload. Legacy pre-fingerprint
 // addItem rows (fingerprint NULL, same kind) are accepted as replays.
 const priorClaim=async(key,kind,fp)=>{
  const row=await first('SELECT * FROM processed_ops WHERE idempotency_key=?',key);
  if(row&&(row.kind!==kind||(row.fingerprint&&row.fingerprint!==fp)))
   throw new Error('IDEMPOTENCY_CONFLICT');
  return row};

 let seedPromise=null;
 function ensureSeed(){
  if(!seedPromise)seedPromise=(async()=>{
   const done=await first("SELECT value FROM meta WHERE key='seeded'");
   if(done)return;
   const now=Date.now();
   const places=[...Array(20)].map((_,i)=>['c'+(i+1),'كرسي '+(i+1),'chair',1,'free',20])
    .concat([['r1','غرفة كبيرة','room',8,'booked',120],['r2','غرفة صغيرة','room',4,'busy',80],
     ['r3','غرفة مذاكرة','room',2,'free',50],['o1','مكتب شهري 1','office',1,'busy',2500],['o2','مكتب شهري 2','office',1,'free',2500]]);
   const products=[['قهوة تركي',30,'مشروبات ساخنة',18],['شاي',15,'مشروبات ساخنة',24],['نسكافيه',30,'مشروبات ساخنة',12],
    ['كابتشينو',45,'مشروبات ساخنة',9],['مياه',10,'مشروبات باردة',30],['عصير',25,'مشروبات باردة',14],['شيبسي',15,'سناكس',5],
    ['شوكولاتة',25,'سناكس',16],['قلم جاف',10,'أدوات مذاكرة',40],['كشكول سلك',35,'أدوات مذاكرة',11],['نوتة',40,'أدوات مذاكرة',3],
    ['هايلايتر',25,'أدوات مذاكرة',4]];
   const bookStart=parseBookingStart('اليوم','16:00',now);
   const stmts=[
    ...places.map(p=>db.prepare('INSERT OR IGNORE INTO places(id,name,kind,capacity,status,price) VALUES(?,?,?,?,?,?)').bind(...p)),
    ...products.map((p,i)=>db.prepare('INSERT OR IGNORE INTO products(id,name,price,cat,stock) VALUES(?,?,?,?,?)').bind('p'+i,...p)),
    db.prepare("INSERT OR IGNORE INTO clients(id,name,phone,type,debt,points) VALUES('1','أحمد سامي','01001234567','مشترك',0,120)"),
    db.prepare("INSERT OR IGNORE INTO clients(id,name,phone,type,debt,points) VALUES('2','سارة محمد','01112345678','عميل',45,30)"),
    db.prepare("INSERT OR IGNORE INTO clients(id,name,phone,type,debt,points) VALUES('3','كريم عادل','01223456789','مستأجر شهري',0,340)"),
    db.prepare("INSERT OR IGNORE INTO work_sessions(id,place_id,client_id,user_name,user_type,started_at,status) VALUES('s1','c3','1','أحمد سامي','مشترك',?,'مفتوحة')").bind(now-95*60000),
    db.prepare("INSERT OR IGNORE INTO work_sessions(id,place_id,client_id,user_name,user_type,started_at,status) VALUES('s2','c7',NULL,'زائر','زائر',?,'مفتوحة')").bind(now-40*60000),
    db.prepare("INSERT OR IGNORE INTO work_sessions(id,place_id,client_id,user_name,user_type,started_at,status) VALUES('s3','r2','2','سارة محمد','عميل',?,'مفتوحة')").bind(now-130*60000),
    db.prepare("INSERT OR IGNORE INTO session_items(id,session_id,product_id,name,price,qty) VALUES('si1','s1','p0','قهوة تركي',30,1)"),
    db.prepare("INSERT OR IGNORE INTO session_items(id,session_id,product_id,name,price,qty) VALUES('si2','s2','p1','شاي',15,1)"),
    db.prepare("INSERT OR IGNORE INTO session_items(id,session_id,product_id,name,price,qty) VALUES('si3','s2','p6','شيبسي',15,1)"),
    db.prepare("INSERT OR IGNORE INTO session_items(id,session_id,product_id,name,price,qty) VALUES('si4','s3','p4','مياه',10,3)"),
    db.prepare("INSERT OR IGNORE INTO bookings(id,client,place_id,date,time,hours,total,deposit,status,starts_at,ends_at) VALUES('b1','فريق تسويق','r1','اليوم','16:00',2,240,48,'مؤكد',?,?)").bind(bookStart,bookStart+2*3600000),
    db.prepare("INSERT OR IGNORE INTO invoices(id,session_id,client_id,user_name,total,time_charge,products_total,method,status,kind,created_at) VALUES('INV-1001',NULL,'3','كريم عادل',90,90,0,'كاش','مدفوعة','quick',?)").bind(now),
    db.prepare("INSERT OR IGNORE INTO expenses(id,title,category,amount,supplier,created_at) VALUES('e1','بن وشاي','مشتريات',420,'محمصة النيل',?)").bind(now-86400000),
    db.prepare("INSERT OR IGNORE INTO expenses(id,title,category,amount,supplier,created_at) VALUES('e2','تنضيف المكان','خدمات',300,'',?)").bind(now-86400000),
    db.prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('seeded','1')"),
   ];
   await db.batch(stmts);
  })().catch(e=>{seedPromise=null;throw e});
  return seedPromise;
 }

 const placesView=async()=>{
  const now=Date.now();
  return all(`SELECT p.id,p.name,p.kind,p.capacity,p.price,
   CASE WHEN EXISTS(SELECT 1 FROM work_sessions s WHERE s.place_id=p.id AND s.status='مفتوحة') THEN 'busy'
        WHEN EXISTS(SELECT 1 FROM bookings b WHERE b.place_id=p.id AND b.status IN ('مؤكد','بانتظار المقدم')
                    AND b.ends_at>? AND b.starts_at<?) THEN 'booked'
        WHEN p.kind='office' THEN p.status ELSE 'free' END AS status
   FROM places p ORDER BY CASE p.kind WHEN 'chair' THEN 0 WHEN 'room' THEN 1 ELSE 2 END,
   CAST(substr(p.id,2) AS INTEGER)`,now,now+12*3600000);
 };
 const sessionsView=async()=>{
  const now=Date.now();
  const rows=await all(`SELECT s.id,s.place_id,s.client_id,s.user_name,s.user_type,s.started_at,s.status,
    p.name AS place,p.kind,p.price AS place_price,
    EXISTS(SELECT 1 FROM subscriptions sub WHERE sub.client_id=s.client_id AND sub.status='active'
           AND sub.starts_at<=? AND sub.ends_at>?) AS subscribed
   FROM work_sessions s JOIN places p ON p.id=s.place_id WHERE s.status='مفتوحة' ORDER BY s.started_at`,now,now);
  if(!rows.length)return[];
  const items=await all(`SELECT session_id,product_id,name,price,qty FROM session_items
   WHERE session_id IN (${rows.map(()=>'?').join(',')}) AND qty>0`,...rows.map(r=>r.id));
  return rows.map(r=>{
   const mins=Math.max(1,Math.round((now-r.started_at)/60000));
   const days=Math.floor(mins/1440),rem=mins%1440;
   const timeCharge=r.subscribed?0:r.kind==='room'?Math.ceil(mins/60)*r.place_price
    :days*60+Math.min(60,Math.ceil(rem/60)*20);
   const its=items.filter(i=>i.session_id===r.id)
    .map(i=>({productId:i.product_id,name:i.name,price:i.price,qty:i.qty}));
   const itemsTotal=its.reduce((a,i)=>a+i.price*i.qty,0);
   return{id:r.id,placeId:r.place_id,place:r.place,
    user:{name:r.user_name,clientId:r.client_id,type:r.user_type},
    startedAt:r.started_at,items:its,invoices:[],status:r.status,
    minutes:mins,timeCharge,itemsTotal,total:timeCharge+itemsTotal,subscribed:!!r.subscribed};
  });
 };
 const invoiceView=r=>({id:r.id,sessionId:r.session_id,clientId:r.client_id,user:r.user_name,
  total:r.total,time:r.time_charge,products:r.products_total,method:r.method,status:r.status,kind:r.kind,
  when:fmtTime(r.created_at),createdAt:r.created_at});
 const bookingView=(r,now=Date.now())=>({id:r.id,client:r.client,clientId:r.client_id,placeId:r.place_id,
  place:r.place_name,date:r.starts_at?fmtDate(r.starts_at,now):r.date,
  time:r.starts_at?fmtTime(r.starts_at):r.time,hours:r.hours,total:r.total,deposit:r.deposit,status:r.status,
  startsAt:r.starts_at,endsAt:r.ends_at});

 return {
  health:async()=>({ok:true,service:'masaha-api',plans:PLANS}),
  dashboard:async(role)=>{guard(role,'dashboard:read');await ensureSeed();const now=Date.now();
   const agg=await first(`SELECT
    (SELECT COALESCE(SUM(total),0) FROM invoices WHERE status='مدفوعة' AND created_at>=?) AS revenue,
    (SELECT COUNT(*) FROM work_sessions WHERE status='مفتوحة') AS sessions,
    (SELECT COUNT(*) FROM bookings WHERE ends_at>? AND status IN ('مؤكد','بانتظار المقدم')) AS bookings,
    (SELECT COUNT(*) FROM clients) AS clients,
    (SELECT COUNT(*) FROM products WHERE stock<=5) AS low_stock`,cairoDayStart(now),now);
   return{revenue:agg.revenue,sessions:agg.sessions,bookings:agg.bookings,clients:agg.clients,
    lowStock:agg.low_stock,places:await placesView()}},
  places:async(role)=>{guard(role,'places:read');await ensureSeed();return placesView()},
  products:async(role)=>{guard(role,'products:read');await ensureSeed();
   return all('SELECT id,name,price,cat,stock FROM products ORDER BY CAST(substr(id,2) AS INTEGER)')},
  clients:async(role)=>{guard(role,'clients:read');await ensureSeed();
   return all('SELECT id,name,phone,type,debt,points FROM clients ORDER BY name')},
  bookings:async(role)=>{guard(role,'bookings:read');await ensureSeed();
   const rows=await all(`SELECT b.*,p.name AS place_name FROM bookings b
    LEFT JOIN places p ON p.id=b.place_id ORDER BY b.starts_at DESC LIMIT 200`);
   return rows.map(r=>bookingView(r))},
  invoices:async(role)=>{guard(role,'invoices:read');await ensureSeed();
   const rows=await all('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 200');
   return rows.map(r=>invoiceView(r))},
  subscriptions:async(role)=>{guard(role,'clients:read');await ensureSeed();
   return all(`SELECT sub.id,sub.client_id AS clientId,c.name AS client,sub.plan,sub.price,
    sub.starts_at AS startsAt,sub.ends_at AS endsAt,sub.status,sub.invoice_id AS invoiceId
    FROM subscriptions sub JOIN clients c ON c.id=sub.client_id ORDER BY sub.created_at DESC LIMIT 200`)},
  expenses:async(role)=>{guard(role,'expenses:read');await ensureSeed();
   const rows=await all('SELECT * FROM expenses ORDER BY created_at DESC LIMIT 200');
   return rows.map(r=>({id:r.id,title:r.title,category:r.category,amount:r.amount,
    supplier:r.supplier||'—',when:fmtDate(r.created_at,Date.now())}))},
  sessions:async(role)=>{guard(role,'sessions:read');await ensureSeed();return sessionsView()},

  createBooking:async(role,input)=>{guard(role,'bookings:write');await ensureSeed();
   const now=Date.now(),hours=+input.hours;
   if(!(hours>0&&hours<=12))throw new Error('BAD_HOURS');
   if(!String(input.client||'').trim())throw new Error('BAD_CLIENT');
   const starts=parseBookingStart(input.date,input.time,now),ends=starts+Math.round(hours*3600000);
   const key=keyOf(input),id=uid('b'),token=uid('t');
   const fp=await fingerprint({op:'createBooking',client:String(input.client).trim(),
    clientId:input.clientId||null,placeId:input.placeId,starts,ends,hours});
   const prior=await priorClaim(key,'createBooking',fp);
   const existing=await first(`SELECT b.*,p.name AS place_name FROM bookings b
    LEFT JOIN places p ON p.id=b.place_id WHERE b.idempotency_key=?`,key);
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT'); // legacy key, payload unverifiable
   if(existing)return bookingView(existing,now);
   const noOverlap=`NOT EXISTS(SELECT 1 FROM bookings b WHERE b.place_id=?
       AND b.status IN ('مؤكد','بانتظار المقدم') AND b.starts_at<? AND ?<b.ends_at)
     AND NOT EXISTS(SELECT 1 FROM work_sessions s WHERE s.place_id=? AND s.status='مفتوحة' AND ?<=?)`;
   // Claim + guarded insert in one batch: overlap check lives inside SQL, and
   // a rejected booking does not burn the key.
   await db.batch([
    claimStmt(key,'createBooking',fp,token,
     `EXISTS(SELECT 1 FROM places WHERE id=?) AND ${noOverlap}`,
     [input.placeId,input.placeId,ends,starts,input.placeId,starts,now]),
    db.prepare(`INSERT INTO bookings(id,client,client_id,place_id,date,time,hours,total,deposit,status,starts_at,ends_at,idempotency_key)
     SELECT ?,?,?,p.id,?,?,?,p.price*?,CAST(ROUND(p.price*?*0.2) AS INTEGER),'بانتظار المقدم',?,?,?
     FROM places p WHERE p.id=? AND ${TOKEN_GUARD}
     ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`)
     .bind(id,String(input.client).trim(),input.clientId||null,input.date||'اليوم',input.time,
      hours,hours,hours,starts,ends,key,input.placeId,key,token),
   ]);
   await priorClaim(key,'createBooking',fp); // concurrent different payload => 409
   const row=await first(`SELECT b.*,p.name AS place_name FROM bookings b
    LEFT JOIN places p ON p.id=b.place_id WHERE b.idempotency_key=?`,key);
   if(!row){
    const place=await first('SELECT id FROM places WHERE id=?',input.placeId);
    throw new Error(place?'BOOKING_OVERLAP':'PLACE_NOT_FOUND');
   }
   return bookingView(row,now)},

  confirmBooking:async(role,input)=>{guard(role,'bookings:write');await ensureSeed();
   await db.prepare(`UPDATE bookings SET status='مؤكد' WHERE id=? AND status='بانتظار المقدم'`)
    .bind(input.id).run();
   const row=await first(`SELECT b.*,p.name AS place_name FROM bookings b
    LEFT JOIN places p ON p.id=b.place_id WHERE b.id=?`,input.id);
   if(!row)throw new Error('NOT_FOUND');
   return bookingView(row)},

  startSession:async(role,input)=>{guard(role,'sessions:write');await ensureSeed();
   const now=Date.now(),key=keyOf(input),id=uid('s'),token=uid('t');
   const userName=String(input.userName||'زائر').trim()||'زائر';
   const fp=await fingerprint({op:'startSession',placeId:input.placeId,
    clientId:input.clientId||null,userName});
   const prior=await priorClaim(key,'startSession',fp);
   const existing=await first('SELECT id FROM work_sessions WHERE idempotency_key=?',key);
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT');
   if(existing){
    const view=(await sessionsView()).find(x=>x.id===existing.id);
    if(!view)throw new Error('SESSION_CLOSED'); // stale replay of a finished session
    return view}
   const free=`EXISTS(SELECT 1 FROM places WHERE id=?)
     AND (? IS NULL OR EXISTS(SELECT 1 FROM clients WHERE id=?))
     AND NOT EXISTS(SELECT 1 FROM work_sessions s WHERE s.place_id=? AND s.status='مفتوحة')
     AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.place_id=? AND b.status='مؤكد'
       AND b.starts_at<=? AND ?<b.ends_at)`;
   // Atomic claim: one open session per place is also a partial-unique index;
   // an active booking on the place blocks the claim inside the same batch.
   // A busy place does not burn the key.
   await db.batch([
    claimStmt(key,'startSession',fp,token,free,
     [input.placeId,input.clientId||null,input.clientId||null,input.placeId,input.placeId,now,now]),
    db.prepare(`INSERT INTO work_sessions(id,place_id,client_id,user_name,user_type,started_at,status,idempotency_key)
     SELECT ?,p.id,c.id,COALESCE(c.name,?),COALESCE(c.type,'زائر'),?,'مفتوحة',?
     FROM places p LEFT JOIN clients c ON c.id=?
     WHERE p.id=? AND ${TOKEN_GUARD}
     ON CONFLICT DO NOTHING`)
     .bind(id,userName,now,key,input.clientId||null,input.placeId,key,token),
   ]);
   await priorClaim(key,'startSession',fp);
   const row=await first('SELECT id FROM work_sessions WHERE idempotency_key=?',key);
   if(!row){
    const place=await first('SELECT id FROM places WHERE id=?',input.placeId);
    if(!place)throw new Error('PLACE_NOT_FOUND');
    if(input.clientId&&!(await first('SELECT id FROM clients WHERE id=?',input.clientId)))
     throw new Error('CLIENT_NOT_FOUND');
    throw new Error('PLACE_BUSY');
   }
   const view=(await sessionsView()).find(x=>x.id===row.id);
   if(!view)throw new Error('SESSION_CLOSED');
   return view},

  addItem:async(role,input)=>{guard(role,'sessions:write');await ensureSeed();
   const qty=Math.trunc(+input.qty);
   if(!qty||Math.abs(qty)>999)throw new Error('BAD_QTY');
   const key=keyOf(input),token=uid('t');
   const fp=await fingerprint({op:'addItem',sessionId:input.sessionId,
    productId:input.productId,qty});
   await priorClaim(key,'addItem',fp);
   // Claim is conditional on the effect being applicable (open session and
   // enough stock / enough on the session): an OUT_OF_STOCK failure leaves
   // the key unspent, so the same retry after restocking really adds. A
   // concurrent replay of the same key applies nothing and is not a false
   // OUT_OF_STOCK; the same key with another payload is a 409.
   const stmts=[claimStmt(key,'addItem',fp,token,
    qty>0?`EXISTS(SELECT 1 FROM work_sessions WHERE id=? AND status='مفتوحة')
       AND EXISTS(SELECT 1 FROM products WHERE id=? AND stock>=?)`
     :`EXISTS(SELECT 1 FROM work_sessions WHERE id=? AND status='مفتوحة')
       AND EXISTS(SELECT 1 FROM session_items WHERE session_id=? AND product_id=? AND qty>=?)`,
    qty>0?[input.sessionId,input.productId,qty]
     :[input.sessionId,input.sessionId,input.productId,-qty])];
   if(qty>0){
    stmts.push(db.prepare(`UPDATE products SET stock=stock-?,version=version+1
     WHERE id=? AND stock>=? AND ${TOKEN_GUARD}
      AND EXISTS(SELECT 1 FROM work_sessions WHERE id=? AND status='مفتوحة')`)
     .bind(qty,input.productId,qty,key,token,input.sessionId));
    stmts.push(db.prepare(`INSERT INTO session_items(id,session_id,product_id,name,price,qty)
     SELECT ?,?,?,p.name,p.price,? FROM products p WHERE p.id=? AND changes()=1
     ON CONFLICT(session_id,product_id) DO UPDATE SET qty=qty+excluded.qty`)
     .bind(uid('si'),input.sessionId,input.productId,qty,input.productId));
   }else{
    const n=-qty;
    stmts.push(db.prepare(`UPDATE session_items SET qty=qty-?
     WHERE session_id=? AND product_id=? AND qty>=? AND ${TOKEN_GUARD}
      AND EXISTS(SELECT 1 FROM work_sessions WHERE id=? AND status='مفتوحة')`)
     .bind(n,input.sessionId,input.productId,n,key,token,input.sessionId));
    stmts.push(db.prepare(`UPDATE products SET stock=stock+?,version=version+1
     WHERE id=? AND changes()=1`).bind(n,input.productId));
    stmts.push(db.prepare(`DELETE FROM session_items WHERE session_id=? AND qty<=0
     AND ${TOKEN_GUARD}`).bind(input.sessionId,key,token));
   }
   await db.batch(stmts);
   const claim=await priorClaim(key,'addItem',fp);
   if(!claim){
    const s=await first('SELECT status FROM work_sessions WHERE id=?',input.sessionId);
    if(!s)throw new Error('NOT_FOUND');
    if(s.status!=='مفتوحة')throw new Error('SESSION_CLOSED');
    throw new Error(qty>0?'OUT_OF_STOCK':'ITEM_NOT_FOUND');
   }
   const view=(await sessionsView()).find(x=>x.id===input.sessionId);
   if(!view)throw new Error('SESSION_CLOSED');
   return view},

  closeSession:async(role,input)=>{guard(role,'sessions:write');await ensureSeed();
   if(!METHODS.includes(input.method))throw new Error('BAD_METHOD');
   const key=keyOf(input),token=uid('t');
   const fp=await fingerprint({op:'closeSession',id:input.id,method:input.method});
   await priorClaim(key,'closeSession',fp);
   const existing=await first(`SELECT * FROM invoices WHERE session_id=? AND kind='close'`,input.id);
   if(existing){
    // Cash vs deferred is a real conflict, not a replay: the loser must not
    // see success while no debt was recorded (or vice versa).
    if(existing.method!==input.method)throw new Error('CLOSE_METHOD_CONFLICT');
    await db.prepare(`INSERT OR IGNORE INTO processed_ops(idempotency_key,kind,created_at,fingerprint,result_id)
     VALUES(?,'closeSession',?,?,?)`).bind(key,Date.now(),fp,existing.id).run();
    return invoiceView(existing)}
   const s=await first('SELECT client_id,status FROM work_sessions WHERE id=?',input.id);
   if(!s)throw new Error('NOT_FOUND');
   if(input.method==='آجل'&&!s.client_id)throw new Error('CREDIT_REGISTERED_ONLY');
   const now=Date.now();
   const mins=`MAX(1,CAST(ROUND((s.closed_at-s.started_at)/60000.0) AS INTEGER))`;
   const timeCharge=`CASE
     WHEN EXISTS(SELECT 1 FROM subscriptions sub WHERE sub.client_id=s.client_id AND sub.status='active'
       AND sub.starts_at<=s.closed_at AND sub.ends_at>s.closed_at) THEN 0
     WHEN p.kind='room' THEN ((${mins}+59)/60)*p.price
     ELSE (${mins}/1440)*60+MIN(60,(((${mins}%1440)+59)/60)*20) END`;
   const productsTotal=`COALESCE((SELECT SUM(price*qty) FROM session_items WHERE session_id=s.id),0)`;
   // Claim first; invoice, counter and debt only happen for the request that
   // actually flipped open->closed, all inside one atomic batch. Totals are
   // aggregated in SQL at claim time so a racing addItem is either fully
   // included (committed before) or rejected as SESSION_CLOSED (after).
   await db.batch([
    claimStmt(key,'closeSession',fp,token,
     `EXISTS(SELECT 1 FROM work_sessions WHERE id=? AND status='مفتوحة')`,[input.id]),
    db.prepare(`UPDATE work_sessions SET status='مقفولة',closed_at=?,version=version+1
     WHERE id=? AND status='مفتوحة' AND ${TOKEN_GUARD}`).bind(now,input.id,key,token),
    db.prepare(`UPDATE counters SET next_invoice=next_invoice+1 WHERE id=1 AND changes()=1`),
    db.prepare(`INSERT INTO invoices(id,session_id,client_id,user_name,total,time_charge,products_total,method,status,kind,idempotency_key,created_at)
     SELECT 'INV-'||(c.next_invoice-1),s.id,s.client_id,s.user_name,
      (${timeCharge})+(${productsTotal}),(${timeCharge}),(${productsTotal}),?,
      CASE WHEN ?='آجل' THEN 'آجل' ELSE 'مدفوعة' END,'close',?,s.closed_at
     FROM work_sessions s JOIN places p ON p.id=s.place_id,counters c
     WHERE s.id=? AND c.id=1 AND changes()=1
     ON CONFLICT DO NOTHING`)
     .bind(input.method,input.method,key,input.id),
    db.prepare(`INSERT INTO debt_ledger(id,client_id,invoice_id,amount,kind,created_at)
     SELECT ?,i.client_id,i.id,i.total,'credit',i.created_at FROM invoices i
     WHERE i.session_id=? AND i.kind='close' AND i.method='آجل' AND changes()=1
     ON CONFLICT(invoice_id,kind) DO NOTHING`).bind(uid('dl'),input.id),
    db.prepare(`UPDATE clients SET debt=debt+COALESCE((SELECT amount FROM debt_ledger
       WHERE invoice_id=(SELECT id FROM invoices WHERE session_id=? AND kind='close') AND kind='credit'),0)
     WHERE id=(SELECT client_id FROM invoices WHERE session_id=? AND kind='close') AND changes()=1`)
     .bind(input.id,input.id),
   ]);
   await priorClaim(key,'closeSession',fp);
   const inv=await first(`SELECT * FROM invoices WHERE session_id=? AND kind='close'`,input.id);
   if(!inv)throw new Error('SESSION_CLOSED');
   if(inv.method!==input.method)throw new Error('CLOSE_METHOD_CONFLICT');
   return invoiceView(inv)},

  quickSale:async(role,input)=>{guard(role,'sessions:write');await ensureSeed();
   if(!METHODS.includes(input.method))throw new Error('BAD_METHOD');
   if(input.method==='آجل'&&!input.clientId)throw new Error('CREDIT_REGISTERED_ONLY');
   const agg=new Map();
   for(const i of input.items||[]){const q=Math.trunc(+i.qty);
    if(!q||q<0||q>999)throw new Error('BAD_QTY');
    agg.set(i.productId,(agg.get(i.productId)||0)+q)}
   const items=[...agg.entries()].map(([productId,qty])=>({productId,qty}))
    .sort((a,b)=>String(a.productId).localeCompare(String(b.productId)));
   if(!items.length||items.length>30)throw new Error('BAD_ITEMS');
   const now=Date.now(),key=keyOf(input),token=uid('t');
   const fp=await fingerprint({op:'quickSale',items,method:input.method,
    clientId:input.clientId||null,userName:input.clientId?null:String(input.userName||'زائر')});
   const prior=await priorClaim(key,'quickSale',fp);
   const existing=await first('SELECT * FROM invoices WHERE idempotency_key=?',key);
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT');
   if(existing)return invoiceView(existing);
   const values=items.map(()=>' (?,?)').join(',');
   const flat=items.flatMap(i=>[i.productId,i.qty]);
   const withItems=`WITH it(product_id,qty) AS (VALUES${values}) `;
   const insufficient=`EXISTS(SELECT 1 FROM it
     LEFT JOIN products p ON p.id=it.product_id WHERE p.id IS NULL OR p.stock<it.qty)`;
   const totalSql=`(SELECT COALESCE(SUM(p.price*it.qty),0) FROM it
     JOIN products p ON p.id=it.product_id)`;
   // Claim only when every line is in stock (and the credit client exists):
   // a failed sale does not burn the key.
   const stmts=[db.prepare(`${withItems}INSERT INTO processed_ops(idempotency_key,kind,created_at,fingerprint,result_id)
     SELECT ?,?,?,?,? WHERE NOT ${insufficient}
      AND (? IS NULL OR EXISTS(SELECT 1 FROM clients WHERE id=?))
     ON CONFLICT(idempotency_key) DO NOTHING`)
    .bind(...flat,key,'quickSale',now,fp,token,input.clientId||null,input.clientId||null)];
   stmts.push(
    db.prepare(`UPDATE counters SET next_invoice=next_invoice+1 WHERE id=1
     AND ${TOKEN_GUARD}`).bind(key,token),
    db.prepare(`${withItems}INSERT INTO invoices(id,session_id,client_id,user_name,total,time_charge,products_total,method,status,kind,idempotency_key,created_at)
     SELECT 'INV-'||(c.next_invoice-1),NULL,?,COALESCE((SELECT name FROM clients WHERE id=?),?),
      ${totalSql},0,${totalSql},?,
      CASE WHEN ?='آجل' THEN 'آجل' ELSE 'مدفوعة' END,'quick',?,?
     FROM counters c WHERE c.id=1 AND changes()=1
     ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`)
     .bind(...flat,input.clientId||null,input.clientId||null,String(input.userName||'زائر'),
      input.method,input.method,key,now),
    ...items.map(i=>db.prepare(`UPDATE products SET stock=stock-?,version=version+1
     WHERE id=? AND stock>=? AND changes()=1`).bind(i.qty,i.productId,i.qty)),
    db.prepare(`INSERT INTO debt_ledger(id,client_id,invoice_id,amount,kind,created_at)
     SELECT ?,i.client_id,i.id,i.total,'credit',i.created_at FROM invoices i
     WHERE i.idempotency_key=? AND i.method='آجل' AND changes()=1
     ON CONFLICT(invoice_id,kind) DO NOTHING`).bind(uid('dl'),key),
    db.prepare(`UPDATE clients SET debt=debt+COALESCE((SELECT amount FROM debt_ledger
       WHERE invoice_id=(SELECT id FROM invoices WHERE idempotency_key=?) AND kind='credit'),0)
     WHERE id=(SELECT client_id FROM invoices WHERE idempotency_key=?) AND changes()=1`).bind(key,key),
   );
   await db.batch(stmts);
   await priorClaim(key,'quickSale',fp);
   const inv=await first('SELECT * FROM invoices WHERE idempotency_key=?',key);
   if(!inv){
    if(input.clientId&&!(await first('SELECT id FROM clients WHERE id=?',input.clientId)))
     throw new Error('CLIENT_NOT_FOUND');
    throw new Error('OUT_OF_STOCK')}
   return invoiceView(inv)},

  sellSubscription:async(role,input)=>{guard(role,'subs:write');await ensureSeed();
   const plan=PLANS.find(p=>p.name===input.plan);
   if(!plan)throw new Error('BAD_PLAN');
   const method=METHODS.includes(input.method)?input.method:'كاش';
   if(method==='آجل'&&!input.clientId)throw new Error('CREDIT_REGISTERED_ONLY');
   const now=Date.now(),key=keyOf(input),token=uid('t');
   const userName=String(input.userName||'عميل').trim()||'عميل';
   const fp=await fingerprint({op:'sellSubscription',plan:plan.name,method,
    clientId:input.clientId||null,userName:input.clientId?null:userName});
   const prior=await priorClaim(key,'sellSubscription',fp);
   const subView=()=>first(`SELECT sub.id,sub.client_id AS clientId,c.name AS client,sub.plan,sub.price,
    sub.starts_at AS startsAt,sub.ends_at AS endsAt,sub.status,sub.invoice_id AS invoiceId
    FROM subscriptions sub JOIN clients c ON c.id=sub.client_id WHERE sub.idempotency_key=?`,key);
   const existing=await subView();
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT');
   if(existing)return existing;
   const clientId=input.clientId||('c-'+key);
   const ends=now+plan.days*86400000;
   await db.batch([
    // Claim conditional on the sale being applicable, so an overlap/client
    // failure burns neither the key nor creates an orphan client.
    claimStmt(key,'sellSubscription',fp,token,
     `(? IS NULL OR EXISTS(SELECT 1 FROM clients WHERE id=?))
      AND NOT EXISTS(SELECT 1 FROM subscriptions WHERE client_id=? AND status='active'
        AND starts_at<? AND ?<ends_at)`,
     [input.clientId||null,input.clientId||null,clientId,ends,now]),
    input.clientId
     ? db.prepare('SELECT 1')
     : db.prepare(`INSERT INTO clients(id,name,phone,type,debt,points,idempotency_key)
        SELECT ?,?,NULL,'مشترك',0,0,? WHERE ${TOKEN_GUARD}
        ON CONFLICT DO NOTHING`).bind(clientId,userName,key,key,token),
    db.prepare(`UPDATE counters SET next_invoice=next_invoice+1 WHERE id=1
     AND ${TOKEN_GUARD}
     AND EXISTS(SELECT 1 FROM clients WHERE id=?)
     AND NOT EXISTS(SELECT 1 FROM subscriptions WHERE client_id=? AND status='active'
       AND starts_at<? AND ?<ends_at)`).bind(key,token,clientId,clientId,ends,now),
    db.prepare(`INSERT INTO invoices(id,session_id,client_id,user_name,total,time_charge,products_total,method,status,kind,idempotency_key,created_at)
     SELECT 'INV-'||(c.next_invoice-1),NULL,cl.id,cl.name,?,?,0,?,
      CASE WHEN ?='آجل' THEN 'آجل' ELSE 'مدفوعة' END,'subscription',?,?
     FROM counters c,clients cl WHERE c.id=1 AND cl.id=? AND changes()=1
     ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`)
     .bind(plan.price,plan.price,method,method,key,now,clientId),
    db.prepare(`INSERT INTO subscriptions(id,client_id,plan,price,starts_at,ends_at,status,invoice_id,idempotency_key,created_at)
     SELECT ?,?,?,?,?,?,'active',i.id,?,? FROM invoices i
     WHERE i.idempotency_key=? AND changes()=1
     ON CONFLICT DO NOTHING`)
     .bind(uid('sub'),clientId,plan.name,plan.price,now,ends,key,now,key),
    db.prepare(`INSERT INTO debt_ledger(id,client_id,invoice_id,amount,kind,created_at)
     SELECT ?,i.client_id,i.id,i.total,'credit',i.created_at FROM invoices i
     WHERE i.idempotency_key=? AND i.method='آجل' AND changes()=1
     ON CONFLICT(invoice_id,kind) DO NOTHING`).bind(uid('dl'),key),
    db.prepare(`UPDATE clients SET debt=debt+COALESCE((SELECT amount FROM debt_ledger
       WHERE invoice_id=(SELECT id FROM invoices WHERE idempotency_key=?) AND kind='credit'),0)
     WHERE id=(SELECT client_id FROM invoices WHERE idempotency_key=?) AND changes()=1`).bind(key,key),
   ]);
   await priorClaim(key,'sellSubscription',fp);
   const sub=await subView();
   if(!sub){
    if(!(await first('SELECT id FROM clients WHERE id=?',clientId)))throw new Error('CLIENT_NOT_FOUND');
    throw new Error('SUBSCRIPTION_OVERLAP');
   }
   return sub},

  addClient:async(role,input)=>{guard(role,'clients:write');await ensureSeed();
   const name=String(input.name||'').trim();if(!name)throw new Error('BAD_CLIENT');
   const key=keyOf(input),id=uid('c'),token=uid('t');
   const phone=input.phone||null,type=input.type||'عميل';
   const fp=await fingerprint({op:'addClient',name,phone,type});
   const prior=await priorClaim(key,'addClient',fp);
   const existing=await first('SELECT id,name,phone,type,debt,points FROM clients WHERE idempotency_key=?',key);
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT');
   if(existing)return existing;
   await db.batch([
    claimStmt(key,'addClient',fp,token,
     `(? IS NULL OR NOT EXISTS(SELECT 1 FROM clients WHERE phone=?))`,[phone,phone]),
    db.prepare(`INSERT INTO clients(id,name,phone,type,debt,points,idempotency_key)
     SELECT ?,?,?,?,0,0,? WHERE ${TOKEN_GUARD} ON CONFLICT DO NOTHING`)
     .bind(id,name,phone,type,key,key,token),
   ]);
   await priorClaim(key,'addClient',fp);
   const row=await first('SELECT id,name,phone,type,debt,points FROM clients WHERE idempotency_key=?',key)
    ||(phone?await first('SELECT id,name,phone,type,debt,points FROM clients WHERE phone=?',phone):null);
   if(!row)throw new Error('CLIENT_EXISTS');
   return row},

  adjustStock:async(role,input)=>{guard(role,'inventory:write');await ensureSeed();
   const delta=Math.trunc(+input.delta);
   if(!delta||Math.abs(delta)>10000)throw new Error('BAD_QTY');
   const key=keyOf(input),token=uid('t');
   const fp=await fingerprint({op:'adjustStock',productId:input.productId,delta});
   await priorClaim(key,'adjustStock',fp);
   // Replay of the same key+delta moves stock once; a failure (would go
   // negative) does not burn the key.
   await db.batch([
    claimStmt(key,'adjustStock',fp,token,
     'EXISTS(SELECT 1 FROM products WHERE id=? AND stock+?>=0)',[input.productId,delta]),
    db.prepare(`UPDATE products SET stock=stock+?,version=version+1
     WHERE id=? AND stock+?>=0 AND ${TOKEN_GUARD}`)
     .bind(delta,input.productId,delta,key,token),
   ]);
   const claim=await priorClaim(key,'adjustStock',fp);
   const row=await first('SELECT id,name,price,cat,stock FROM products WHERE id=?',input.productId);
   if(!row)throw new Error('NOT_FOUND');
   if(!claim)throw new Error('OUT_OF_STOCK');
   return row},

  addExpense:async(role,input)=>{guard(role,'expenses:write');await ensureSeed();
   const amount=+input.amount;
   if(!(amount>0))throw new Error('BAD_AMOUNT');
   const key=keyOf(input),id=uid('e'),now=Date.now(),token=uid('t');
   const title=String(input.title||'مصروف'),category=input.category||'مشتريات',
    supplier=input.supplier||'';
   const fp=await fingerprint({op:'addExpense',title,category,amount,supplier});
   const prior=await priorClaim(key,'addExpense',fp);
   const existing=await first('SELECT * FROM expenses WHERE idempotency_key=?',key);
   if(existing&&!prior)throw new Error('IDEMPOTENCY_CONFLICT');
   if(existing)return{id:existing.id,title:existing.title,category:existing.category,
    amount:existing.amount,supplier:existing.supplier||'—',when:'الآن'};
   await db.batch([
    claimStmt(key,'addExpense',fp,token),
    db.prepare(`INSERT INTO expenses(id,title,category,amount,supplier,created_at,idempotency_key)
     SELECT ?,?,?,?,?,?,? WHERE ${TOKEN_GUARD}
     ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`)
     .bind(id,title,category,amount,supplier,now,key,key,token),
   ]);
   await priorClaim(key,'addExpense',fp);
   const r=await first('SELECT * FROM expenses WHERE idempotency_key=?',key);
   if(!r)throw new Error('NOT_FOUND');
   return{id:r.id,title:r.title,category:r.category,amount:r.amount,supplier:r.supplier||'—',when:'الآن'}},
 };
}
