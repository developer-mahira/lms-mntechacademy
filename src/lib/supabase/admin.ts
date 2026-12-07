import 'server-only';
import { createClient } from '@supabase/supabase-js';
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { global:{fetch:(input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,cache:'no-store'})}, auth: { autoRefreshToken: false, persistSession: false } });
}
