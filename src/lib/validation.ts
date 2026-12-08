import { z } from 'zod';
export const studentLoginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });
export const staffLoginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });
const applicationIdSchema = z.string().trim().toUpperCase().regex(/^(?:MN-\d{4}-[A-Z0-9]{2,4}-\d{4,}|MNT-\d{4}-[A-Z0-9]{1,8})$/,'Enter your official Application ID.');
export const studentSignupSchema = z.object({ applicationId:applicationIdSchema, email:z.string().trim().email().max(254), batchId:z.string().uuid(), password:z.string().min(10).max(128), confirmPassword:z.string().min(10).max(128) }).refine(v=>v.password===v.confirmPassword,{path:['confirmPassword'],message:'Passwords do not match.'});
export const studentPasswordResetSchema = z.object({ applicationId:applicationIdSchema, email:z.string().trim().email().max(254), password:z.string().min(10).max(128), confirmPassword:z.string().min(10).max(128) }).refine(v=>v.password===v.confirmPassword,{path:['confirmPassword'],message:'Passwords do not match.'});
export const classSchema = z.object({ title: z.string().trim().min(2).max(120), scheduled_at: z.string().datetime({ offset: true }), meeting_link: z.string().url().max(2048).refine(value=>{try{return ['http:','https:'].includes(new URL(value).protocol);}catch{return false;}},'Meeting link must use HTTP or HTTPS.'), batch_id: z.string().uuid(), status: z.enum(['upcoming','live','completed']) });
export const paymentSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });
