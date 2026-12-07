import { loginAdmin } from '@/app/actions';
import { StaffLogin } from '@/components/staff-login';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseConfig } from '@/lib/supabase/config';
export const dynamic='force-dynamic';
export default async function AdminLogin({searchParams}:{searchParams:{error?:string}}){
 if(!hasSupabaseConfig())return <StaffLogin role="Admin" action={loginAdmin} error="setup"/>;
 let noAdmin=false;
 try{const {count,error}=await createAdminClient().from('profiles').select('id',{count:'exact',head:true}).eq('role','admin');noAdmin=!error&&count===0;}catch{}
 return <StaffLogin role="Admin" action={loginAdmin} error={searchParams.error} noAdmin={noAdmin}/>;
}
