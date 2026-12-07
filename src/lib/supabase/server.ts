import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
export async function createClient() {
  const jar = cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global:{fetch:(input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,cache:'no-store'})},
    cookies: {
      getAll() { return jar.getAll(); },
      setAll(cookiesToSet: {name:string;value:string;options:CookieOptions}[]) {
        try {
          cookiesToSet.forEach(({name,value,options})=>{const removing=value===''||options?.maxAge===0;jar.set({name,value,...options,httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:removing?0:43200,...(removing?{expires:new Date(0)}:{})});});
        } catch { /* Server Components cannot write cookies; middleware refreshes them. */ }
      }
    }
  });
}
