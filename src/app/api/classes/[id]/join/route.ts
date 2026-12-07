import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentAcademyMonth } from '@/lib/dates';
export async function POST(request:Request,{params}:{params:{id:string}}) {
  const origin=request.headers.get('origin');
  if(!origin || new URL(origin).host!==new URL(request.url).host) return NextResponse.json({error:'Request origin is not allowed.'},{status:403});
  const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
  if(!user) return NextResponse.redirect(new URL('/login',process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000'));
  const admin=createAdminClient();
  const {data:p}=await admin.from('profiles').select('id,role,status,batch_id,allow_class_links,force_password_change').eq('id',user.id).maybeSingle();
  const month=currentAcademyMonth();
  if(!p || p.role!=='student' || p.status!=='active' || p.force_password_change || p.allow_class_links===false) return NextResponse.json({error:'Fee pending / not approved — Class link locked'}, {status:403});
  const [{data:payment},{data:klass}]=await Promise.all([
    admin.from('fee_payments').select('status').eq('student_id',p.id).eq('batch_id',p.batch_id).eq('month',month).maybeSingle(),
    admin.from('classes').select('id,batch_id,meeting_link,status').eq('id',params.id).maybeSingle(),
  ]);
  if((p.allow_class_links!==true&&(!payment || payment.status!=='approved')) || !klass || klass.batch_id!==p.batch_id || !['upcoming','live'].includes(klass.status)) return NextResponse.json({error:'Fee pending / not approved — Class link locked'}, {status:403});
  const {error}=await admin.from('attendance').upsert({class_id:klass.id,student_id:p.id,attendance_status:'present',joined_at:new Date().toISOString()},{onConflict:'class_id,student_id'});
  if(error) return NextResponse.json({error:'Could not record attendance.'},{status:500});
  await admin.from('activity_logs').insert({user_id:p.id,action:'class_joined',meta:{class_id:klass.id}});
  try { const target=new URL(klass.meeting_link); if(!['http:','https:'].includes(target.protocol)) throw new Error(); return NextResponse.redirect(target,303); } catch { return NextResponse.json({error:'Meeting link is invalid.'},{status:500}); }
}
