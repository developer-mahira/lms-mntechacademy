import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL('/signup?error=verification', request.url));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL('/signup?error=verification', request.url));

  const applicationId = String(data.user.user_metadata?.application_id || '');
  const batchId = String(data.user.user_metadata?.batch_id || '');
  if (!applicationId || !batchId) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL('/signup?error=link', request.url));
  }

  const admin = createAdminClient();
  const { data: confirmed, error: userError } = await admin.auth.admin.getUserById(data.user.id);
  if (userError || !confirmed.user?.email_confirmed_at) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL('/signup?error=verification', request.url));
  }

  const { error: linkError } = await admin.rpc('complete_student_registration', {
    p_user_id: data.user.id,
    p_application_id: applicationId,
    p_batch_id: batchId,
  });
  if (linkError) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL('/signup?error=link', request.url));
  }

  return NextResponse.redirect(new URL('/student', request.url));
}
