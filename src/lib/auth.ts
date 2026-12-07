import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
export type Role = 'admin' | 'teacher' | 'student';
export async function getProfile() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('id,full_name,email,role,application_id,batch_id,phone,status,force_password_change,allow_class_links').eq('id', user.id).maybeSingle();
  if (!profile || profile.status !== 'active') return null;
  return { supabase, user, profile };
}
export async function requireRole(role: Role) {
  const result = await getProfile();
  if (!result) redirect('/login');
  if (result.profile.role !== role) redirect(`/${result.profile.role}`);
  if (result.profile.force_password_change) redirect('/change-password');
  return result;
}
