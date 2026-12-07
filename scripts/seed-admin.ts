import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
config({ path: '.env.local' });
const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const email=process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(), password=process.env.SEED_ADMIN_PASSWORD, fullName=process.env.SEED_ADMIN_NAME?.trim()||'MN Tech Administrator';
if(!url||!key||!email||!password){console.error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env.local.');process.exit(1);}
if(password.length<12){console.error('SEED_ADMIN_PASSWORD must be at least 12 characters.');process.exit(1);}
const supabase=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
async function main(){
 let userId:string|undefined;let page=1;
 while(!userId){const {data,error}=await supabase.auth.admin.listUsers({page,perPage:1000});if(error)throw error;userId=data.users.find(u=>u.email?.toLowerCase()===email)?.id;if(userId||data.users.length<1000)break;page++;}
 if(userId){const {error}=await supabase.auth.admin.updateUserById(userId,{password,email_confirm:true,user_metadata:{full_name:fullName}});if(error)throw error;}
 else {const {data,error}=await supabase.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:fullName}});if(error||!data.user)throw error||new Error('Admin account could not be created.');userId=data.user.id;}
 const {error}=await supabase.from('profiles').upsert({id:userId,full_name:fullName,email,role:'admin',application_id:null,batch_id:null,status:'active',force_password_change:false},{onConflict:'id'});if(error)throw error;
 console.log(`Admin account ready: ${email}`);
}
main().catch(error=>{console.error(error.message||error);process.exit(1);});
