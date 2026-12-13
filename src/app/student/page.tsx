import { requireRole } from '@/lib/auth';
import { PaymentUpload } from '@/components/payment-upload';
import { Dashboard,Empty,PageHeader,Panel,Stat } from '@/components/dashboard';
import { currentAcademyMonth } from '@/lib/dates';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AttendanceReportRow } from '@/lib/attendance';

type StudentClass={id:string;batch_id:string;title:string;scheduled_at:string;status:'upcoming'|'live'|'completed'};
export default async function StudentPage(){
  const {supabase,profile}=await requireRole('student');
  const month=currentAcademyMonth();
  const [batchQuery,feeQuery,classQuery,attendanceReportQuery,enrollmentQuery]=await Promise.all([
    profile.batch_id?createAdminClient().from('batches').select('id,name,description,monthly_fee').eq('id',profile.batch_id).maybeSingle():Promise.resolve({data:null}),
    supabase.from('fee_payments').select('id,month,amount,status,admin_note,created_at,batch_id').eq('student_id',profile.id).order('month',{ascending:false}),
    supabase.rpc('student_classes'),
    supabase.rpc('attendance_report',{p_limit:10000}).order('scheduled_at',{ascending:false}).limit(10000),
    profile.application_id?supabase.from('enrollments').select('*').eq('application_id',profile.application_id).maybeSingle():Promise.resolve({data:null,error:null})
  ]);
  const batch=batchQuery.data;
  const fees=feeQuery.data||[];
  const currentFee=fees.find(f=>f.month===month&&f.batch_id===profile.batch_id);
  const allClasses=(classQuery.data||[]) as StudentClass[];
  const classes=allClasses.filter(c=>c.status==='upcoming'||c.status==='live');
  const completedClasses=allClasses.filter(c=>c.status==='completed').sort((a,b)=>new Date(b.scheduled_at).getTime()-new Date(a.scheduled_at).getTime());
  const attendance=(attendanceReportQuery.data||[]) as AttendanceReportRow[];
  const attendanceByClass=new Map(attendance.map(row=>[row.class_id,row]));
  const enrollment=enrollmentQuery.data;
  const enrollmentGroups:[string,[string,string][]][]=[
    ['Application',[['Application ID',enrollment?.application_id],['Status',enrollment?.status],['Submitted',enrollment?.submitted_at?new Date(enrollment.submitted_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'}):null]]],
    ['Course & enrollment',[['Track',enrollment?.track],['Course',enrollment?.course],['Requested batch',enrollment?.batch],['Schedule',enrollment?.schedule],['Learning mode',enrollment?.mode],['Application city',enrollment?.city],['Referral',enrollment?.referral]]],
    ['Personal details',[['Full name',enrollment?.full_name],['Guardian name',enrollment?.guardian_name],['Date of birth',enrollment?.date_of_birth],['Gender',enrollment?.gender],['Email',enrollment?.email],['Phone',enrollment?.phone],['WhatsApp',enrollment?.whatsapp],['City',enrollment?.personal_city],['Address',enrollment?.address]]],
    ['Education',[['Qualification',enrollment?.qualification],['Institution',enrollment?.institution],['Field of study',enrollment?.field_of_study],['Completion year',enrollment?.completion_year],['Current status',enrollment?.student_status]]],
    ['Technical background',[['Computer proficiency',enrollment?.computer_proficiency],['Programming experience',enrollment?.programming_experience],['Technologies',enrollment?.technologies],['Previous experience',enrollment?.previous_experience],['Laptop/computer',enrollment?.has_laptop],['Internet access',enrollment?.internet_availability],['Previous course',enrollment?.previous_course],['Previous course details',enrollment?.previous_course_details]]],
    ['Learning goals',[['Reason for joining',enrollment?.reason_for_joining],['Expected outcome',enrollment?.expected_outcome],['Career goal',enrollment?.career_goal],['Weekly commitment',enrollment?.weekly_commitment]]],
    ['Emergency contact',[['Name',enrollment?.emergency_name],['Relationship',enrollment?.emergency_relationship],['Phone',enrollment?.emergency_phone]]],
  ];
  const linkAllowed=profile.allow_class_links===true||(profile.allow_class_links===null&&currentFee?.status==='approved');
  const presentCount=attendance.filter(a=>a.attendance_status==='present').length;
  const attendancePercent=attendance.length?Math.round(presentCount/attendance.length*100):0;

  return <Dashboard name={profile.full_name} role="student" active="Overview">
    <PageHeader title={`Good to see you, ${profile.full_name.split(' ')[0]}`} subtitle="Pick up where you left off and keep building momentum."/>
    <div className="stats">
      <Stat label="My batch" value={batch?.name||'Unassigned'} icon="▦"/>
      <Stat label={`Fee status · ${month}`} value={currentFee?.status||'Unpaid'} icon="◷"/>
      <Stat label="Classes available" value={classes.length} icon="▤"/>
      <Stat label="Account status" value={profile.status} icon="◉"/>
    </div>
    <div className="grid-two">
      <Panel title="My profile" meta="Student account"><div className="profile-card"><span className="avatar">{profile.full_name.split(/\s+/).map((x:string)=>x[0]).slice(0,2).join('').toUpperCase()}</span><div><h2>{profile.full_name}</h2><p>{profile.application_id} · {profile.email}</p><p>{batch?.name||'No batch assigned'}</p></div></div></Panel>
      <Panel title="This month's fee" meta={month}><div className="fee-summary"><strong>PKR {Number(batch?.monthly_fee||0).toLocaleString()}</strong><span className={`badge ${currentFee?.status||'rejected'}`}>{currentFee?.status||'Unpaid'}</span><p className="muted">{currentFee?.admin_note||'Upload your payment receipt to request approval.'}</p></div></Panel>
    </div>
    <section id="profile"><Panel title="My enrollment profile" meta="Private · visible only to you and academy admins">{enrollment?<div className="profile-details">{enrollmentGroups.map(([group,fields])=><section key={group}><h3>{group}</h3><dl>{fields.map(([label,value])=><div key={label} className={String(value||'').length>85?'span-all':''}><dt>{label}</dt><dd>{value===null||value===undefined||String(value).trim()===''?'Not provided':String(value)}</dd></div>)}</dl></section>)}</div>:<p className="alert error">No official enrollment record is linked to your account. Please contact an academy administrator with your Application ID and email.</p>}</Panel></section>
    <section id="upcoming-classes"><Panel title="Upcoming & live classes" meta="Meeting links unlock after fee approval"><div className="class-list">
      {classes.map(c=>{const unlocked=linkAllowed&&profile.status==='active';const lockMessage=profile.allow_class_links===false?'Class link disabled by academy admin':'Fee pending / not approved — Class link locked';return <article className="class-card" key={c.id}><span className={`badge ${c.status}`}>{c.status}</span><h3>{c.title}</h3><p>{new Date(c.scheduled_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</p><p>{batch?.name}</p>{unlocked?<form method="post" action={`/api/classes/${c.id}/join`}><button className="button primary">Join class <span>↗</span></button></form>:<div className="button locked">{lockMessage}</div>}</article>})}
      {!classes.length&&<Empty>No upcoming classes are scheduled.</Empty>}
    </div></Panel></section>
    <section id="classes"><Panel title="Completed classes" meta="Class history and your attendance"><div className="class-list">{completedClasses.map(c=>{const record=attendanceByClass.get(c.id);const status=record?.attendance_status;return <article className="class-card" key={c.id}><span className={`badge ${status||'completed'}`}>{status||'Attendance pending'}</span><h3>{c.title}</h3><p>{new Date(c.scheduled_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</p><p>{batch?.name}</p>{status==='present'&&record?.joined_at&&<p className="muted">Joined {new Date(record.joined_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</p>}</article>})}{!completedClasses.length&&<Empty>No completed classes yet.</Empty>}</div></Panel></section>
    <section id="fees"><Panel title="Submit a fee payment" meta="JPG, PNG or WEBP · Up to 10 MB"><PaymentUpload defaultMonth={month}/><h3 className="subheading">Payment history</h3><div className="table-wrap"><table><thead><tr><th>Month</th><th>Amount</th><th>Status</th><th>Admin note</th><th>Submitted</th></tr></thead><tbody>{fees.map(f=><tr key={f.id}><td>{f.month}</td><td>PKR {Number(f.amount).toLocaleString()}</td><td><span className={`badge ${f.status}`}>{f.status}</span></td><td>{f.admin_note||'—'}</td><td>{new Date(f.created_at).toLocaleDateString()}</td></tr>)}</tbody></table>{!fees.length&&<Empty>No payments submitted yet.</Empty>}</div></Panel></section>
    <section id="attendance"><Panel title="My attendance" meta={`${attendancePercent}% attendance`}><div className="table-wrap"><table><thead><tr><th>Class</th><th>Class date</th><th>Status</th><th>Joined at</th></tr></thead><tbody>{attendance.map(a=><tr key={a.class_id}><td>{a.class_title}</td><td>{new Date(a.scheduled_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</td><td><span className={`badge ${a.attendance_status}`}>{a.attendance_status}</span></td><td>{a.joined_at?new Date(a.joined_at).toLocaleString('en-PK',{timeZone:'Asia/Karachi'}):'—'}</td></tr>)}</tbody></table>{attendanceReportQuery.error?<p className="alert error">Attendance report is unavailable. Please ensure database migration 004_attendance_report.sql has been applied.</p>:!attendance.length&&<Empty>Your completed class attendance will appear here.</Empty>}</div></Panel></section>
  </Dashboard>;
}
