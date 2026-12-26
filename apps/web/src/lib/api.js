import {createORPCClient} from '@orpc/client';import {RPCLink} from '@orpc/client/fetch';
// Role comes only from the Better Auth session cookie on the server.
// No role header, no localStorage authority.
export const API_BASE='https://masaha-api.zeyadsleem1.workers.dev';
// Every request has a hard timeout: a hung connection must never freeze the
// cashier until reload. Mutations carry a stable intent idempotency key, so
// retrying after a timeout is safe (the server replays, never duplicates).
export const REQUEST_TIMEOUT_MS=15000;
export function timeoutFetch(url,init={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(
  Object.assign(new Error('timeout'),{name:'TimeoutError'})),REQUEST_TIMEOUT_MS);
 const upstream=init.signal;
 const onAbort=()=>controller.abort(upstream.reason);
 if(upstream){
  if(upstream.aborted)controller.abort(upstream.reason);
  else upstream.addEventListener('abort',onAbort,{once:true});
 }
 return fetch(url,{...init,signal:controller.signal})
  .finally(()=>{clearTimeout(timer);
   if(upstream)upstream.removeEventListener('abort',onAbort)});
}
const link=new RPCLink({url:API_BASE+'/rpc',
 fetch:(url,init)=>timeoutFetch(url,{...init,credentials:'include'})});
export const api=createORPCClient(link);
async function authFetch(path,body){
 const r=await timeoutFetch(API_BASE+path,{method:body?'POST':'GET',credentials:'include',
  headers:body?{'content-type':'application/json'}:undefined,
  body:body?JSON.stringify(body):undefined});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw new Error(data?.error||data?.message||'حصلت مشكلة، جرّب تاني');
 return data;
}
export const authApi={
 setupStatus:()=>authFetch('/api/setup/status'),
 setup:(name,email,password)=>authFetch('/api/setup',{name,email,password}),
 signIn:(email,password)=>authFetch('/api/auth/sign-in/email',{email,password}),
 signOut:()=>authFetch('/api/auth/sign-out',{}),
 session:()=>authFetch('/api/auth/get-session'),
 createEmployee:(name,email,password)=>authFetch('/api/employees',{name,email,password}),
};
export const newKey=()=>crypto.randomUUID();
