import {oc} from '@orpc/contract';import {z} from 'zod';
// نموذج الشغل:
// - الجلسة هي الحساب المفتوح، وليها: مستخدم (عميل مسجل أو زائر باسمه)،
//   منتجات اشتراها أثناء الجلسة، وفاتورة بتطلع عند الخروج (وممكن دفعات جزئية).
// - المنتج بيتحط على الجلسة، والفاتورة مربوطة بالجلسة والمستخدم معًا.
// - المصروف داخلي (شراء بن/شاي/كراسات، تنضيف...) عمره ما بيتحط على جلسة ولا مستخدم.
const Place=z.object({id:z.string(),name:z.string(),kind:z.string(),capacity:z.number(),status:z.string(),price:z.number()});
export const contract={
 health:oc.output(z.object({ok:z.boolean(),service:z.string()})),
 dashboard:oc.output(z.any()),
 places:oc.output(z.array(Place)),
 products:oc.output(z.array(z.any())),
 clients:oc.output(z.array(z.any())),
 bookings:oc.output(z.array(z.any())),
 invoices:oc.output(z.array(z.any())),
 sessions:oc.output(z.array(z.any())),
 expenses:oc.output(z.array(z.any())),
 subscriptions:oc.output(z.array(z.any())),
 createBooking:oc.input(z.object({client:z.string(),placeId:z.string(),date:z.string(),time:z.string(),hours:z.number(),clientId:z.string().optional(),idempotencyKey:z.string().optional()})).output(z.any()),
 startSession:oc.input(z.object({placeId:z.string(),userName:z.string(),clientId:z.string().optional(),idempotencyKey:z.string().optional()})).output(z.any()),
 addItem:oc.input(z.object({sessionId:z.string(),productId:z.string(),qty:z.number().int().default(1),idempotencyKey:z.string().optional()})).output(z.any()),
 closeSession:oc.input(z.object({id:z.string(),method:z.string().default('كاش'),idempotencyKey:z.string().optional()})).output(z.any()),
 quickSale:oc.input(z.object({items:z.array(z.object({productId:z.string(),qty:z.number().int().positive()})),userName:z.string().optional(),clientId:z.string().optional(),method:z.string().default('كاش'),idempotencyKey:z.string().optional()})).output(z.any()),
 addExpense:oc.input(z.object({title:z.string(),category:z.string(),amount:z.number(),supplier:z.string().optional(),idempotencyKey:z.string().optional()})).output(z.any()),
 confirmBooking:oc.input(z.object({id:z.string()})).output(z.any()),
 sellSubscription:oc.input(z.object({plan:z.string(),userName:z.string().optional(),clientId:z.string().optional(),method:z.string().default('كاش'),idempotencyKey:z.string().optional()})).output(z.any()),
 addClient:oc.input(z.object({name:z.string(),phone:z.string().optional(),type:z.string().optional(),idempotencyKey:z.string().optional()})).output(z.any()),
 adjustStock:oc.input(z.object({productId:z.string(),delta:z.number().int(),idempotencyKey:z.string().optional()})).output(z.any()),
};
