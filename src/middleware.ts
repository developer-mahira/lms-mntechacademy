import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasSupabaseConfig } from '@/lib/supabase/config';
import { AUTH_COOKIE_MAX_AGE_SECONDS } from '@/lib/supabase/cookies';
export async function middleware(request: NextRequest) {
  const path=request.nextUrl.pathname;
  if(path==='/admin/login'||path==='/teacher/login'){const response=NextResponse.next();response.headers.set('Cache-Control','private, no-store');return response;}
  if(!hasSupabaseConfig())return NextResponse.redirect(new URL('/login?error=setup',request.url));
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet: {name:string;value:string;options:CookieOptions}[]) {
        cookiesToSet.forEach(({name,value})=>request.cookies.set(name,value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({name,value,options})=>{const removing=value===''||options?.maxAge===0;response.cookies.set(name,value,{...options,httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:removing?0:AUTH_COOKIE_MAX_AGE_SECONDS,...(removing?{expires:new Date(0)}:{})});});
      }
    }
  });
  const { data: { user } } = await supabase.auth.getUser();
  response.headers.set('Cache-Control','private, no-store');
  if (path.startsWith('/admin') || path.startsWith('/teacher') || path.startsWith('/student')) {
    if (!user) return redirectWithSession('/login',request.url,response);
    // Dashboard pages/actions enforce role and account state themselves. Keep
    // middleware focused on refreshing the auth session instead of querying
    // the profile a second time before every server-rendered dashboard.
  }
  return response;
}
function redirectWithSession(destination:string,requestUrl:string,refreshed:NextResponse){
  const redirect=NextResponse.redirect(new URL(destination,requestUrl));
  refreshed.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));
  redirect.headers.set('Cache-Control','private, no-store');
  for(const name of ['cache-control','expires','pragma']){const value=refreshed.headers.get(name);if(value)redirect.headers.set(name,value);}
  return redirect;
}
export const config = { matcher: ['/admin/:path*','/teacher/:path*','/student/:path*','/change-password'] };
