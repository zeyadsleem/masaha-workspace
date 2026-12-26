// Better Auth (email/password, RBAC role on user). Fail-closed: when D1 or the
// secret is missing, or the session lookup errors, callers must deny — never
// fall back to a default role or a client-supplied header.
import {betterAuth} from 'better-auth';import {drizzleAdapter} from 'better-auth/adapters/drizzle';
import {drizzle} from 'drizzle-orm/d1';import * as schema from './db/schema.mjs';
export const TRUSTED_ORIGINS=['https://masaha-workspace.pages.dev','http://localhost:5173','http://localhost:4173'];
export function createAuth(env){
 if(!env?.DB||!env?.BETTER_AUTH_SECRET)return null;
 return betterAuth({database:drizzleAdapter(drizzle(env.DB,{schema}),{provider:'sqlite',schema}),
  secret:env.BETTER_AUTH_SECRET,baseURL:env.BETTER_AUTH_URL||'https://masaha-api.zeyadsleem1.workers.dev',
  emailAndPassword:{enabled:true},
  user:{additionalFields:{role:{type:'string',defaultValue:'employee',input:false}}},
  // Frontend (pages.dev) and API (workers.dev) are different sites, so the
  // session cookie must be SameSite=None; Secure or fetch will never send it.
  advanced:{useSecureCookies:true,defaultCookieAttributes:{sameSite:'none',secure:true,httpOnly:true,path:'/'}},
  trustedOrigins:TRUSTED_ORIGINS});
}
// Returns {id,email,name,role} only for a verified session with a known role.
// Any missing config, missing session, unknown role or lookup error => null (deny).
export async function sessionUser(env,headers){
 const auth=createAuth(env);if(!auth)return null;
 try{
  const s=await auth.api.getSession({headers});
  const u=s?.user;
  if(!u||!['manager','employee'].includes(u.role))return null;
  return{id:u.id,email:u.email,name:u.name,role:u.role};
 }catch{return null}
}
