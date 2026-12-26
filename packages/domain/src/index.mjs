// Pure domain: pricing rules + RBAC matrix. No I/O, no framework.
export const PRICES={hour:20,dayCap:60,depositPct:20};
export const PLANS=[{name:'يوم كامل',price:60,days:1},{name:'أسبوعي',price:300,days:7},{name:'أسبوعين',price:450,days:14},{name:'شهري',price:700,days:30}];
export const priceTime=(minutes,hour=PRICES.hour,dayCap=PRICES.dayCap)=>{const days=Math.floor(minutes/1440),rem=minutes%1440;return days*dayCap+Math.min(dayCap,Math.ceil(rem/60)*hour)};
export const deposit=(total,pct=PRICES.depositPct)=>Math.round(total*pct/100);
export const overlaps=(a,b,c,d)=>a<d&&c<b;
export const sessionTotal=(timeCharge,items)=>timeCharge+items.reduce((a,i)=>a+i.price*i.qty,0);
// RBAC: manager = all 19 apps; employee = day-to-day only (no expenses/purchases/reports/settings/employees/offices/store).
export const PERMISSIONS={
 manager:['*'],
 employee:['dashboard:read','sessions:read','sessions:write','bookings:read','bookings:write','clients:read','clients:write','subs:write','invoices:read','products:read','places:read']};
export const can=(role,action)=>{const list=PERMISSIONS[role]||[];return list.includes('*')||list.includes(action)};
