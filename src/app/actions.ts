'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getProfile, requireRole } from '@/lib/auth';
import { classSchema } from '@/lib/validation';
import { studentLoginSchema,staffLoginSchema,studentSignupSchema,studentPasswordResetSchema } from '@/lib/validation';
import { hasSupabaseConfig } from '@/lib/supabase/config';
import { normalizeEnrollmentFormConfig } from '@/lib/enrollment-form-default';

export async function loginStudent(form: FormData) {
  if(!hasSupabaseConfig())redirect('/login?error=setup');
  const email=String(form.get('email')||'').trim().toLowerCase(), password=String(form.get('password')||'');
  if(!studentLoginSchema.safeParse({email,password}).success) redirect('/login?error=invalid');
  const admin=createAdminClient();
  const [{data:allowed,error:limitError},{data:p}]=await Promise.all([
    admin.rpc('consume_login_attempt',{target_email:email}),
    admin.from('profiles').select('id,role,status').eq('email',email).maybeSingle()
  ]);
  if(limitError||!allowed) redirect('/login?error=invalid');
  const supabase=await createClient();
  if(!p || p.role!=='student' || p.status!=='active') { await admin.rpc('record_login_failure',{target_email:email}); redirect('/login?error=invalid'); }
  const {error}=await supabase.auth.signInWithPassword({email,password});
  if(error) { await admin.rpc('record_login_failure',{target_email:email}); redirect('/login?error=invalid'); }
  await Promise.all([
    admin.rpc('clear_login_attempt',{target_email:email}),
    admin.from('activity_logs').insert({user_id:p.id,action:'login',meta:{role:'student'}})
  ]);
  redirect('/student');
}
export async function resetStudentPassword(form:FormData) {
  if(!hasSupabaseConfig())return {error:'Portal setup is incomplete. Please contact an administrator.'};
  const values={applicationId:String(form.get('application_id')||'').trim().toUpperCase(),email:String(form.get('email')||'').trim().toLowerCase(),password:String(form.get('password')||''),confirmPassword:String(form.get('confirm_password')||'')};
  const parsed=studentPasswordResetSchema.safeParse(values);
  if(!parsed.success)return {error:parsed.error.issues[0]?.message||'Please enter valid password details.'};

  const admin=createAdminClient();
  const {data:allowed,error:limitError}=await admin.rpc('consume_login_attempt',{target_email:parsed.data.email});
  if(limitError||!allowed)return {error:'Too many attempts. Please wait a few minutes and try again.'};
  const {data:enrollment,error:enrollmentError}=await admin.from('enrollments').select('application_id,email,portal_user_id').eq('application_id',parsed.data.applicationId).maybeSingle();
  if(enrollmentError||!enrollment||!enrollment.portal_user_id||enrollment.email?.trim().toLowerCase()!==parsed.data.email){
    await admin.rpc('record_login_failure',{target_email:parsed.data.email});
    return {error:'Application ID and enrollment email do not match, or no student portal account is linked yet.'};
  }
  const {data:profile,error:profileError}=await admin.from('profiles').select('id,role,status,email,application_id').eq('id',enrollment.portal_user_id).maybeSingle();
  if(profileError||!profile||profile.role!=='student'||profile.status!=='active'||profile.application_id!==enrollment.application_id||profile.email.trim().toLowerCase()!==parsed.data.email){
    await admin.rpc('record_login_failure',{target_email:parsed.data.email});
    return {error:'Application ID and enrollment email do not match, or no student portal account is linked yet.'};
  }
  const {data:authRecord,error:authError}=await admin.auth.admin.getUserById(profile.id);
  if(authError||!authRecord.user||authRecord.user.email?.trim().toLowerCase()!==parsed.data.email){
    await admin.rpc('record_login_failure',{target_email:parsed.data.email});
    return {error:'Unable to verify your student account. Please contact the academy administrator.'};
  }
  const {error:updateError}=await admin.auth.admin.updateUserById(profile.id,{password:parsed.data.password});
  if(updateError)return {error:'Unable to update your password right now. Please try again shortly.'};
  // Verify the newly set password through the same public Auth flow used by login.
  // This also establishes the student session, so the recovery form can take them
  // straight into the portal instead of sending them back to a possibly stale login.
  const supabase=await createClient();
  const {error:signInError}=await supabase.auth.signInWithPassword({email:parsed.data.email,password:parsed.data.password});
  if(signInError)return {error:'Your password was updated, but automatic sign-in failed. Please sign in manually or contact an administrator.'};
  await admin.rpc('clear_login_attempt',{target_email:parsed.data.email});
  await admin.from('activity_logs').insert({user_id:profile.id,action:'student_password_reset',meta:{role:'student'}});
  return {success:true,message:'Password updated successfully. Redirecting to your portal…',redirectTo:'/student'};
}
export async function registerStudent(form:FormData) {
  if(!hasSupabaseConfig())return {error:'Portal setup is incomplete. Add the three Supabase values to .env.local and restart the app.'};
  const values={applicationId:String(form.get('application_id')||'').trim().toUpperCase(),email:String(form.get('email')||'').trim().toLowerCase(),batchId:String(form.get('batch_id')||''),password:String(form.get('password')||''),confirmPassword:String(form.get('confirm_password')||'')};
  const parsed=studentSignupSchema.safeParse(values);
  if(!parsed.success)return {error:parsed.error.issues[0]?.message||'Signup details are invalid.'};
  const admin=createAdminClient();
  const [{data:enrollment},{data:batch}]=await Promise.all([
    admin.from('enrollments').select('id,application_id,email,full_name,status,portal_user_id').eq('application_id',parsed.data.applicationId).maybeSingle(),
    admin.from('batches').select('id').eq('id',parsed.data.batchId).eq('is_active',true).maybeSingle()
  ]);
  if(!enrollment||!enrollment.email||enrollment.email.trim().toLowerCase()!==parsed.data.email)return {error:'Your Application ID and enrollment email do not match our records.'};
  if(enrollment.portal_user_id)return {error:'A portal account is already linked to this Application ID. Please sign in or contact an administrator.'};
  if(['rejected','cancelled','withdrawn'].includes(String(enrollment.status||'').trim().toLowerCase()))return {error:'This enrollment is not eligible for portal access. Please contact the academy administrator.'};
  if(!batch)return {error:'Select an available active batch.'};
  const userMetadata={application_id:enrollment.application_id,batch_id:batch.id};
  let userId:string;
  let createdByThisRequest=true;
  const {data:created,error:createError}=await admin.auth.admin.createUser({
    email:parsed.data.email,
    password:parsed.data.password,
    email_confirm:true,
    user_metadata:userMetadata,
  });
  if(createError||!created.user){
    const message=createError?.message.toLowerCase()||'';
    if(!message.includes('already')&&!message.includes('registered')&&!message.includes('duplicate')){
      return {error:'Unable to create your portal account right now. Please try again or contact an administrator.'};
    }

    // Earlier email-confirmation attempts may have left an unlinked Auth user.
    // Reuse only an account that has no portal profile; never overwrite staff/student accounts.
    let existingUser:null|{id:string;email?:string|null}=null;
    for(let page=1;page<=20&&!existingUser;page++){
      const {data:userPage,error:userListError}=await admin.auth.admin.listUsers({page,perPage:1000});
      if(userListError)return {error:'An existing pending account was found for this email. Please ask an administrator to link it.'};
      existingUser=userPage.users.find(user=>user.email?.trim().toLowerCase()===parsed.data.email)||null;
      if(userPage.users.length<1000)break;
    }
    if(!existingUser)return {error:'A portal account already exists with this email. Please sign in or contact an administrator.'};
    const {data:existingProfile}=await admin.from('profiles').select('id,role').eq('id',existingUser.id).maybeSingle();
    if(existingProfile)return {error:'This email is already linked to an active portal account. Please sign in or contact an administrator.'};
    const {error:updateError}=await admin.auth.admin.updateUserById(existingUser.id,{
      password:parsed.data.password,
      email_confirm:true,
      user_metadata:userMetadata,
    });
    if(updateError)return {error:'Unable to update the existing pending account. Please contact an administrator.'};
    userId=existingUser.id;
    createdByThisRequest=false;
  }else{
    userId=created.user.id;
  }

  const {error:linkError}=await admin.rpc('complete_student_registration',{
    p_user_id:userId,
    p_application_id:enrollment.application_id,
    p_batch_id:batch.id,
  });
  if(linkError){
    if(createdByThisRequest)await admin.auth.admin.deleteUser(userId);
    return {error:'Account created, but enrollment linking failed. Please contact an administrator to verify your Application ID and batch.'};
  }

  // Admin createUser sends no email. Create a browser session immediately so the
  // student can start using the portal without SMTP or an email-confirmation link.
  const supabase=await createClient();
  const {error:signInError}=await supabase.auth.signInWithPassword({email:parsed.data.email,password:parsed.data.password});
  if(signInError)return {success:true,message:'Account created successfully. Please sign in using your email and password.'};
  await admin.from('activity_logs').insert({user_id:userId,action:'signup',meta:{role:'student',application_id:enrollment.application_id}});
  redirect('/student');
}
export async function loginStaff(form: FormData) { return authenticateStaff(form); }
export async function loginAdmin(form: FormData) { return authenticateStaff(form,'admin'); }
export async function loginTeacher(form: FormData) { return authenticateStaff(form,'teacher'); }
async function authenticateStaff(form:FormData,expectedRole?:'admin'|'teacher') {
  const errorPath=expectedRole?`/${expectedRole}/login?error=`:'/login?tab=staff&error=';
  if(!hasSupabaseConfig())redirect(`${errorPath}setup`);
  const email=String(form.get('email')||'').trim().toLowerCase(), password=String(form.get('password')||'');
  if(!staffLoginSchema.safeParse({email,password}).success) redirect(`${errorPath}invalid`);
  const admin=createAdminClient();
  const [{data:allowed,error:limitError},{data:profile}]=await Promise.all([
    admin.rpc('consume_login_attempt',{target_email:email}),
    admin.from('profiles').select('id,role,status').eq('email',email).maybeSingle()
  ]);
  if(limitError||!allowed) redirect(`${errorPath}invalid`);
  if(!profile || profile.role==='student' || profile.status!=='active' || (expectedRole&&profile.role!==expectedRole)) {
    await admin.rpc('record_login_failure',{target_email:email});
    redirect(`${errorPath}invalid`);
  }
  const supabase=await createClient(); const {data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error || !data.user) { await admin.rpc('record_login_failure',{target_email:email}); redirect(`${errorPath}invalid`); }
  if(profile.id!==data.user.id) { await supabase.auth.signOut(); await admin.rpc('record_login_failure',{target_email:email}); redirect(`${errorPath}invalid`); }
  await Promise.all([
    admin.rpc('clear_login_attempt',{target_email:email}),
    admin.from('activity_logs').insert({user_id:data.user.id,action:'login',meta:{role:profile.role}})
  ]);
  redirect(`/${profile.role}`);
}
export async function logout() { const supabase=await createClient(); await supabase.auth.signOut(); redirect('/login'); }
export async function saveClass(form: FormData) {
  const result=await getProfile();
  if(!result) return {error:'Sign in required'};
  const {supabase,profile}=result;
  if(profile.force_password_change) redirect('/change-password');
  const localTime=String(form.get('scheduled_at')||''); const scheduledAt=/([zZ]|[+-]\d\d:\d\d)$/.test(localTime)?localTime:`${localTime}:00+05:00`;
  const parsed=classSchema.safeParse({title:form.get('title'),scheduled_at:scheduledAt,meeting_link:form.get('meeting_link'),batch_id:form.get('batch_id'),status:form.get('status')||'upcoming'});
  if(!parsed.success) return {error:'Check the class details and meeting link.'};
  if(profile.role==='teacher') { const {data:b}=await supabase.from('batches').select('id').eq('id',parsed.data.batch_id).eq('teacher_id',profile.id).maybeSingle(); if(!b) return {error:'You can only manage classes for your batches.'}; }
  if(profile.role!=='admin' && profile.role!=='teacher') return {error:'Not authorized'};
  const id=String(form.get('id')||''); const payload={...parsed.data,created_by:profile.id};
  const {error}=id?await supabase.from('classes').update(payload).eq('id',id):await supabase.from('classes').insert(payload);
  if(error) return {error:error.message};
  await createAdminClient().from('activity_logs').insert({user_id:profile.id,action:id?'class_link_changed':'class_created',meta:{batch_id:payload.batch_id,title:payload.title}});
  revalidatePath('/admin'); revalidatePath('/teacher'); revalidatePath('/student'); return {success:true};
}
export async function deleteClass(form:FormData) { const result=await getProfile();if(!result||!['admin','teacher'].includes(result.profile.role))return {error:'Not authorized'};if(result.profile.force_password_change)redirect('/change-password');const {supabase,profile}=result;const id=String(form.get('id')||'');const {error}=await supabase.from('classes').delete().eq('id',id);if(error)return {error:error.message};await createAdminClient().from('activity_logs').insert({user_id:profile.id,action:'class_deleted',meta:{class_id:id}});revalidatePath('/admin');revalidatePath('/teacher');revalidatePath('/student');return {success:true}; }
export async function createBatch(form:FormData) { const {supabase}=await requireRole('admin'); const name=String(form.get('name')||'').trim().slice(0,100),description=String(form.get('description')||'').trim().slice(0,500),monthly_fee=Number(form.get('monthly_fee')||0); if(!name||!Number.isFinite(monthly_fee)||monthly_fee<0)return {error:'Enter a valid batch name and fee.'}; const {error}=await supabase.from('batches').insert({name,description,monthly_fee}); if(error)return {error:error.message}; revalidatePath('/admin');revalidatePath('/signup');return {success:true}; }
export async function deleteBatch(form:FormData) { const {supabase}=await requireRole('admin'); const id=String(form.get('id')||'');const {error}=await supabase.from('batches').delete().eq('id',id);if(error)return {error:'This batch still has payment records or could not be deleted. Deactivate it instead.'};revalidatePath('/admin');revalidatePath('/signup');return {success:true}; }
export async function setBatchActive(form:FormData) { const {supabase}=await requireRole('admin'); const id=String(form.get('id')||''),active=String(form.get('active'))==='true'; const {error}=await supabase.from('batches').update({is_active:active}).eq('id',id); if(error)return {error:error.message}; revalidatePath('/admin');revalidatePath('/signup');revalidatePath('/teacher');return {success:true}; }
export async function setBatchFee(form:FormData) { const {supabase}=await requireRole('admin');const id=String(form.get('id')||''),fee=Number(form.get('monthly_fee'));if(!id||!Number.isFinite(fee)||fee<0||fee>100000000)return {error:'Enter a valid monthly fee.'};const {error}=await supabase.from('batches').update({monthly_fee:fee}).eq('id',id);if(error)return {error:error.message};revalidatePath('/admin');revalidatePath('/student');return {success:true}; }
export async function assignTeacher(form:FormData) { const {supabase}=await requireRole('admin'); const batch=String(form.get('batch_id')||''),teacher=String(form.get('teacher_id')||'')||null;if(teacher){const {data:t}=await supabase.from('profiles').select('id').eq('id',teacher).eq('role','teacher').eq('status','active').maybeSingle();if(!t)return {error:'Choose an active teacher account.'};}const {error}=await supabase.from('batches').update({teacher_id:teacher}).eq('id',batch); if(error)return {error:error.message}; revalidatePath('/admin'); revalidatePath('/teacher'); return {success:true}; }
export async function assignStudentBatch(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const studentId=String(form.get('student_id')||''),batchId=String(form.get('batch_id')||'')||null;
 const admin=createAdminClient();
 const {data:student,error:studentError}=await admin.from('profiles').select('id,application_id,batch_id,role').eq('id',studentId).maybeSingle();
 if(studentError||!student||student.role!=='student')return {error:'Student account could not be found.'};
 let batch:null|{id:string;name:string}=null;
 if(batchId){
  const {data,error}=await admin.from('batches').select('id,name,is_active').eq('id',batchId).maybeSingle();
  if(error||!data||!data.is_active)return {error:'Choose an active batch.'};
  batch={id:data.id,name:data.name};
 }
 let enrollment:null|{application_id:string;course:string|null;batch:string|null}=null;
 if(student.application_id){
  const {data,error}=await admin.from('enrollments').select('application_id,course,batch').eq('application_id',student.application_id).maybeSingle();
  if(error)return {error:'Could not load the linked enrollment. No batch information was changed.'};
  if(!data)return {error:'No official enrollment is linked to this student. No batch information was changed.'};
  enrollment=data;
 }
 if(batch&&enrollment){
  const {error}=await admin.from('enrollments').update({course:batch.name,batch:batch.name}).eq('application_id',enrollment.application_id);
  if(error)return {error:'The official enrollment course could not be updated. The student batch was not changed.'};
 }
 const {error:profileError}=await admin.from('profiles').update({batch_id:batch?.id||null}).eq('id',studentId).eq('role','student');
 if(profileError){
  if(batch&&enrollment)await admin.from('enrollments').update({course:enrollment.course,batch:enrollment.batch}).eq('application_id',enrollment.application_id);
  return {error:'The student batch could not be updated. The previous enrollment course was restored.'};
 }
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'student_batch_assigned',meta:{student_id:studentId,previous_batch_id:student.batch_id,batch_id:batch?.id||null,enrollment_synced:Boolean(batch&&enrollment)}});
 revalidatePath('/admin');revalidatePath('/student');revalidatePath('/teacher');
 return {success:true,message:batch?'Batch and official enrollment course updated across the portal.':'Batch assignment removed; the official application course is preserved.'};
}
export async function setStudentAccess(form:FormData) { const {supabase}=await requireRole('admin'); const id=String(form.get('id')||''),access=String(form.get('access')||''); if(!['true','false','auto'].includes(access))return {error:'Invalid access setting.'}; const {error}=await supabase.from('profiles').update({allow_class_links:access==='auto'?null:access==='true'}).eq('id',id).eq('role','student'); if(error)return {error:error.message}; revalidatePath('/admin'); revalidatePath('/student'); return {success:true}; }
export async function setStudentStatus(form:FormData) { const {supabase}=await requireRole('admin'); const id=String(form.get('id')||''),status=String(form.get('status')||''); if(!['active','suspended'].includes(status))return {error:'Invalid student status.'}; const {error}=await supabase.from('profiles').update({status}).eq('id',id).eq('role','student'); if(error)return {error:error.message}; revalidatePath('/admin'); return {success:true}; }
export async function resetUserPassword(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const id=String(form.get('id')||'');
 if(!id)return {error:'Choose a valid account to reset.'};
 const admin=createAdminClient();
 const {data:target,error:targetError}=await admin.from('profiles').select('id,email,role').eq('id',id).maybeSingle();
 if(targetError||!target||!['student','teacher'].includes(target.role))return {error:'That student or teacher account could not be found.'};
 const password=`MN-${crypto.randomUUID().slice(0,12)}aA!`;
 // Mark first so an Auth password update can never leave the user past the
 // mandatory-change gate. Revert the flag if Auth rejects the reset.
 const {error:flagError}=await admin.from('profiles').update({force_password_change:true}).eq('id',id).eq('role',target.role);
 if(flagError)return {error:'Could not prepare the account for a temporary password. No password was changed.'};
 const {data,error}=await admin.auth.admin.updateUserById(id,{password});
 if(error||!data.user){
  await admin.from('profiles').update({force_password_change:false}).eq('id',id).eq('role',target.role);
  return {error:'Temporary password could not be set. The account password is unchanged.'};
 }
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'password_reset',meta:{target_user:id,target_role:target.role}});
 revalidatePath('/admin');
 return {success:true,message:'Temporary password generated. It is shown once; the account holder must change it at next sign in.',credentials:{email:data.user.email||target.email,password,application_id:null}};
}
export async function updateAccount(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const id=String(form.get('id')||''),name=String(form.get('full_name')||'').trim().slice(0,120),email=String(form.get('email')||'').trim().toLowerCase(),phone=String(form.get('phone')||'').trim().slice(0,40),course=String(form.get('course')||'').trim().slice(0,120);
 if(!id||!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {error:'Enter a valid name and email.'};
 const admin=createAdminClient();
 const {data:old,error:oldError}=await admin.from('profiles').select('id,role,application_id,full_name,email,phone').eq('id',id).maybeSingle();
 if(oldError||!old||old.role==='admin')return {error:'That account cannot be edited here.'};
 const {data:duplicate,error:duplicateError}=await admin.from('profiles').select('id').eq('email',email).neq('id',id).maybeSingle();
 if(duplicateError)return {error:'Could not verify whether this email is already used.'};
 if(duplicate)return {error:'That email is already used by another account.'};
 let enrollment:null|{application_id:string;full_name:string|null;email:string|null;phone:string|null;course:string|null}=null;
 if(old.role==='student'){
  if(!old.application_id)return {error:'This student has no official Application ID linked.'};
  const {data,error}=await admin.from('enrollments').select('application_id,full_name,email,phone,course').eq('application_id',old.application_id).maybeSingle();
  if(error||!data)return {error:'The linked official enrollment could not be found. No profile fields were changed.'};
  enrollment=data;
  const {error:enrollmentError}=await admin.from('enrollments').update({full_name:name,email,phone,course}).eq('application_id',enrollment.application_id);
  if(enrollmentError)return {error:'The official enrollment could not be updated. No profile fields were changed.'};
 }
 const {error:profileError}=await admin.from('profiles').update({full_name:name,email,phone}).eq('id',id);
 if(profileError){
  if(enrollment)await admin.from('enrollments').update({full_name:enrollment.full_name,email:enrollment.email,phone:enrollment.phone,course:enrollment.course}).eq('application_id',enrollment.application_id);
  return {error:'The profile could not be updated. Previous enrollment details were restored.'};
 }
 const {error:authError}=await admin.auth.admin.updateUserById(id,{email,email_confirm:true,user_metadata:{full_name:name}});
 if(authError){
  await admin.from('profiles').update({full_name:old.full_name,email:old.email,phone:old.phone}).eq('id',id);
  if(enrollment)await admin.from('enrollments').update({full_name:enrollment.full_name,email:enrollment.email,phone:enrollment.phone,course:enrollment.course}).eq('application_id',enrollment.application_id);
  return {error:'Supabase Auth rejected the change. Previous profile and enrollment details were restored.'};
 }
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'account_updated',meta:{target_user:id,role:old.role,enrollment_synced:Boolean(enrollment)}});
 revalidatePath('/admin');revalidatePath('/student');revalidatePath('/teacher');
 return {success:true,message:enrollment?'Profile and linked enrollment details updated everywhere.':'Profile updated successfully.'};
}
export async function deleteAccount(form:FormData) { const {profile}=await requireRole('admin');const id=String(form.get('id')||'');const admin=createAdminClient();const {data:target}=await admin.from('profiles').select('role').eq('id',id).maybeSingle();if(!target||target.role==='admin')return {error:'That account cannot be deleted here.'};const {data:payments}=await admin.from('fee_payments').select('screenshot_path').eq('student_id',id);if(payments?.length)await admin.storage.from('fee-screenshots').remove(payments.map(p=>p.screenshot_path));await admin.from('activity_logs').insert({user_id:profile.id,action:'account_deleted',meta:{target_user:id,role:target.role}});const {error}=await admin.auth.admin.deleteUser(id);if(error)return {error:error.message};revalidatePath('/admin');return {success:true}; }
export async function setTeacherStatus(form:FormData) { const {supabase}=await requireRole('admin');const id=String(form.get('id')||''),status=String(form.get('status')||'');if(!['active','suspended'].includes(status))return {error:'Invalid teacher status.'};const {error}=await supabase.from('profiles').update({status}).eq('id',id).eq('role','teacher');if(error)return {error:error.message};revalidatePath('/admin');revalidatePath('/teacher');return {success:true}; }
export async function setAttendanceStatus(form:FormData) {
 const result=await getProfile();
 if(!result||!['admin','teacher'].includes(result.profile.role))return {error:'Only an administrator or the assigned teacher can update attendance.'};
 const {profile}=result;
 if(profile.force_password_change)redirect('/change-password');
 const classId=String(form.get('class_id')||''),studentId=String(form.get('student_id')||''),status=String(form.get('status')||'');
 if(!classId||!studentId||!['present','absent'].includes(status))return {error:'Choose a valid attendance status.'};
 const admin=createAdminClient();
 const [{data:klass},{data:student}]=await Promise.all([
  admin.from('classes').select('id,batch_id,scheduled_at').eq('id',classId).maybeSingle(),
  admin.from('profiles').select('id,batch_id,role').eq('id',studentId).maybeSingle()
 ]);
 if(!klass||!student||student.role!=='student'||student.batch_id!==klass.batch_id)return {error:'This student is not enrolled in the selected class batch.'};
 if(profile.role==='teacher'){
  const {data:batch}=await admin.from('batches').select('teacher_id').eq('id',klass.batch_id).maybeSingle();
  if(batch?.teacher_id!==profile.id)return {error:'You can only update attendance for your assigned batches.'};
 }
 const {error}=await admin.from('attendance').upsert({class_id:classId,student_id:studentId,attendance_status:status,joined_at:status==='present'?new Date().toISOString():klass.scheduled_at},{onConflict:'class_id,student_id'});
 if(error)return {error:error.message};
 await admin.from('activity_logs').insert({user_id:profile.id,action:'attendance_corrected',meta:{class_id:classId,student_id:studentId,status}});
 revalidatePath('/admin');revalidatePath('/student');revalidatePath('/teacher');
 return {success:true,message:`Attendance marked ${status}.`};
}
export async function reviewPayment(form: FormData) {
  const {supabase,profile}=await requireRole('admin');
  const id=String(form.get('id')||''), status=String(form.get('status')||''), note=String(form.get('note')||'').slice(0,500);
  if(!id || !['approved','rejected'].includes(status)) return {error:'Invalid review.'};
  const {error}=await supabase.from('fee_payments').update({status,admin_note:note,reviewed_by:profile.id,reviewed_at:new Date().toISOString()}).eq('id',id);
  if(error) return {error:error.message};
  await supabase.from('activity_logs').insert({user_id:profile.id,action:`payment_${status}`,meta:{payment_id:id,note}}); revalidatePath('/admin'); revalidatePath('/student'); return {success:true};
}
export async function preparePaymentUpload(month:string,mime:string) {
  const {supabase,profile}=await requireRole('student');
  if(!profile.batch_id)return {error:'Your account is not assigned to a batch.'};
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!['image/jpeg','image/png','image/webp'].includes(mime))return {error:'Choose a valid month and a JPG, PNG or WEBP image.'};
  const {data:old}=await supabase.from('fee_payments').select('id,status').eq('student_id',profile.id).eq('batch_id',profile.batch_id).eq('month',month).maybeSingle();
  if(old&&old.status!=='rejected')return {error:'A payment for this month is already under review or approved.'};
  const ext=mime==='image/jpeg'?'jpg':mime==='image/png'?'png':'webp',path=`${profile.id}/${month}/${crypto.randomUUID()}.${ext}`;
  const {data,error}=await createAdminClient().storage.from('fee-screenshots').createSignedUploadUrl(path);
  if(error||!data)return {error:error?.message||'Could not prepare the secure upload.'};
  return {success:true,path,token:data.token};
}
export async function submitPaymentUpload(month:string,path:string) {
  const {supabase,profile}=await requireRole('student');
  if(!profile.batch_id)return {error:'Your account is not assigned to a batch.'};
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!new RegExp(`^${profile.id}/${month}/[a-f0-9-]+\\.(jpg|png|webp)$`).test(path))return {error:'Invalid payment upload.'};
  const {data:old}=await supabase.from('fee_payments').select('id,status').eq('student_id',profile.id).eq('batch_id',profile.batch_id).eq('month',month).maybeSingle();
  if(old&&old.status!=='rejected')return {error:'A payment for this month is already under review or approved.'};
  const admin=createAdminClient(); const {data:metadata,error:infoError}=await admin.storage.from('fee-screenshots').info(path);
  if(infoError||!metadata||typeof metadata.size!=='number'||metadata.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(metadata.contentType||''))return {error:'Receipt validation failed. Upload a JPG, PNG or WEBP image up to 10 MB.'};
  const {data:file,error:downloadError}=await admin.storage.from('fee-screenshots').download(path);
  if(downloadError||!file)return {error:'Could not validate the uploaded receipt.'};
  const bytes=new Uint8Array(await file.arrayBuffer()),ascii=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
  const signatureOk=metadata.contentType==='image/jpeg'?bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:metadata.contentType==='image/png'?bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':metadata.contentType==='image/webp'?ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP':false;
  if(!signatureOk)return {error:'The file contents do not match a supported image type.'};
  const {data:batch}=await admin.from('batches').select('id,monthly_fee').eq('id',profile.batch_id).single();
  if(!batch)return {error:'Your batch is unavailable.'};
  if(old){const {data,error}=await admin.from('fee_payments').update({batch_id:batch.id,amount:batch.monthly_fee,screenshot_path:path,status:'pending',admin_note:'',reviewed_by:null,reviewed_at:null}).eq('id',old.id).eq('status','rejected').select('id');if(error||!data?.length)return {error:error?.message||'Could not update the rejected payment.'};}
  else {const {error}=await admin.from('fee_payments').insert({student_id:profile.id,batch_id:batch.id,month,amount:batch.monthly_fee,screenshot_path:path,status:'pending',admin_note:''});if(error)return {error:error.message};}
  await admin.from('activity_logs').insert({user_id:profile.id,action:'payment_submitted',meta:{month,batch_id:batch.id}});
  revalidatePath('/student'); return {success:true};
}
export async function createUser(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const admin=createAdminClient();
 const name=String(form.get('full_name')||'').trim().slice(0,120), email=String(form.get('email')||'').trim().toLowerCase(), role=String(form.get('role')||''), batch=String(form.get('batch_id')||'')||null, phone=String(form.get('phone')||'').trim().slice(0,40);
 if(!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['teacher','admin'].includes(role)) return {error:'Enter a name, valid email and staff role. Student accounts must be linked through official enrollment signup.'};
 if(role==='teacher'&&!batch) return {error:'Choose a batch for this teacher account.'};
 if(role==='admin'&&batch)return {error:'Admin accounts are not assigned to a student batch.'};
 if(batch){const {data:targetBatch,error:batchError}=await admin.from('batches').select('id,teacher_id,is_active').eq('id',batch).maybeSingle();if(batchError||!targetBatch||!targetBatch.is_active)return {error:'Choose an active batch.'};if(role==='teacher'&&targetBatch.teacher_id)return {error:'This batch already has a teacher. Assign the new teacher to another batch or change the batch assignment first.'};}

 // One email maps to one Supabase Auth identity. Never make a second login with
 // the same email or silently convert a student/admin into a teacher.
 const {data:existingProfile,error:profileLookupError}=await admin.from('profiles').select('id,role').eq('email',email).maybeSingle();
 if(profileLookupError)return {error:'Could not check existing portal profiles. Please retry.'};
 if(existingProfile)return {error:`This email already belongs to a ${existingProfile.role} portal account. Use another email for a separate account, or reset/manage the existing account from its dashboard section.`};

 const temp=`MN-${crypto.randomUUID().slice(0,12)}aA!`;
 let userId:string;
 let createdAuthUser=false;
 const {data:user,error}=await admin.auth.admin.createUser({email,password:temp,email_confirm:true,user_metadata:{full_name:name,force_password_change:true}});
 if(user?.user){
  userId=user.user.id;
  createdAuthUser=true;
 }else{
  const message=error?.message.toLowerCase()||'';
  if(!message.includes('already')&&!message.includes('registered')&&!message.includes('duplicate'))return {error:'Could not create the account. Please retry or contact support.'};
  // Recover only an orphan Auth record with no portal profile. Keep it linked
  // to the same identity; never delete or repurpose an existing portal user.
  let existingAuthUser:null|{id:string;email?:string|null}=null;
  for(let page=1;page<=20&&!existingAuthUser;page++){
   const {data:userPage,error:listError}=await admin.auth.admin.listUsers({page,perPage:1000});
   if(listError)return {error:'The email exists in Supabase Auth, but its account could not be verified. Confirm Vercel and the Supabase dashboard use the same project.'};
   existingAuthUser=userPage.users.find(item=>item.email?.trim().toLowerCase()===email)||null;
   if(userPage.users.length<1000)break;
  }
  if(!existingAuthUser)return {error:'This email is already registered in the Supabase project connected to the portal, but could not be found in the currently checked users list. Check the project URL in Vercel and Supabase Auth > Users.'};
  const {data:linkedProfile,error:linkedProfileError}=await admin.from('profiles').select('id,role').eq('id',existingAuthUser.id).maybeSingle();
  if(linkedProfileError)return {error:'This Auth account could not be checked safely. No account was changed.'};
  if(linkedProfile)return {error:`This email is already linked to a ${linkedProfile.role} portal account. Reset its password from the account list, or use a different email for another role.`};
  const {error:reuseError}=await admin.auth.admin.updateUserById(existingAuthUser.id,{password:temp,email_confirm:true,user_metadata:{full_name:name,force_password_change:true}});
  if(reuseError)return {error:'An unlinked Auth account exists for this email, but could not be recovered. No existing account was deleted.'};
  userId=existingAuthUser.id;
 }

 const application_id:string|null=null;
 const {error:pe}=await admin.from('profiles').insert({id:userId,full_name:name,email,role,application_id,batch_id:batch,phone,force_password_change:true});
 if(pe){if(createdAuthUser)await admin.auth.admin.deleteUser(userId);return {error:createdAuthUser?'Could not save the account profile. The new Auth user was rolled back.':'Could not link the existing Auth user to a profile. The Auth user was preserved; retry or contact support.'};}
 if(role==='teacher'&&batch){const {data:assigned,error:assignError}=await admin.from('batches').update({teacher_id:userId}).eq('id',batch).is('teacher_id',null).select('id').maybeSingle();if(assignError||!assigned){await admin.from('profiles').delete().eq('id',userId);if(createdAuthUser)await admin.auth.admin.deleteUser(userId);return {error:'Teacher account could not be assigned to that batch. Refresh the dashboard and try again.'};}}
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'user_created',meta:{role,email,application_id,reused_unlinked_auth_user:!createdAuthUser}}); revalidatePath('/admin');revalidatePath('/teacher');
 return {success:true,message:'Account created. Share this temporary password once; the teacher must replace it at first sign in.',credentials:{email,password:temp,application_id}};
}
export async function changePassword(form:FormData) {
 const result=await getProfile(); if(!result) redirect('/login'); const password=String(form.get('password')||''),confirmPassword=String(form.get('confirm_password')||'');
 if(password.length<10) return {error:'Use at least 10 characters.'};
 if(password!==confirmPassword)return {error:'Passwords do not match.'};
 const {error}=await result.supabase.auth.updateUser({password}); if(error) return {error:error.message};
 const admin=createAdminClient(); const {error:profileError}=await admin.from('profiles').update({force_password_change:false}).eq('id',result.profile.id);
 if(profileError)return {error:'Password was changed, but account activation did not finish. Submit your new password again or contact an admin.'};
 await admin.from('activity_logs').insert({user_id:result.profile.id,action:'password_changed',meta:{}});
 return {success:true,message:'Password changed successfully.',redirectTo:`/${result.profile.role}`};
}

export async function saveAcademyCourse(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const admin=createAdminClient();
 const submittedId=String(form.get('id')||'').trim(),id=submittedId||String(form.get('title')||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const title=String(form.get('title')||'').trim().slice(0,120),courseCode=String(form.get('course_code')||'').trim().toUpperCase();
 const category=String(form.get('category')||'').trim().slice(0,60),duration=String(form.get('duration')||'').trim().slice(0,40);
 const visual=String(form.get('visual')||'✦').trim().slice(0,12),shortTitle=String(form.get('short_title')||title).trim().slice(0,60);
 const shortDescription=String(form.get('short_description')||'').trim().slice(0,280),suitableFor=String(form.get('suitable_for')||'').trim().slice(0,280),outcome=String(form.get('outcome')||'').trim().slice(0,500);
 const list=(value:FormDataEntryValue|null,limit:number)=>String(value||'').split(',').map(item=>item.trim().slice(0,80)).filter(Boolean).slice(0,limit);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||!title||!category||!duration||!shortDescription)return {error:'Enter a course name, category, duration, and short description.'};
 if(!/^[A-Z0-9]{2,4}$/.test(courseCode))return {error:'Use a unique 2–4 character course ID code, such as FE or PY.'};
 const {data:existing,error:existingError}=await admin.from('academy_courses').select('course_code,modules,sort_order').eq('id',id).maybeSingle();
 if(existingError)return {error:'Course catalog is unavailable. Apply migration 009_managed_academy_courses.sql first.'};
 if(!submittedId&&existing)return {error:'A course with this name already exists. Edit the existing course instead.'};
 const {data:duplicate,error:duplicateError}=await admin.from('academy_courses').select('id').eq('course_code',courseCode).neq('id',id).maybeSingle();
 if(duplicateError)return {error:'Could not check whether this course ID code is already in use.'};
 if(duplicate)return {error:'That course ID code is already in use. Choose another code.'};
 const course={id,course_code:courseCode,title,short_title:shortTitle,duration,category,visual,short_description:shortDescription,suitable_for:suitableFor,skills:list(form.get('skills'),12),technologies:list(form.get('technologies'),12),outcome,modules:existing?.modules||[],admissions_open:['on','true'].includes(String(form.get('admissions_open')||'')),is_active:['on','true'].includes(String(form.get('is_active')||'')),sort_order:existing?.sort_order??1000,updated_at:new Date().toISOString()};
 const {error}=await admin.from('academy_courses').upsert(course,{onConflict:'id'});
 if(error)return {error:'Could not save this course. Check the course ID, code, and required fields.'};
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:existing?'academy_course_updated':'academy_course_created',meta:{course_id:id,title,admissions_open:course.admissions_open,is_active:course.is_active}});
 revalidatePath('/admin');
 return {success:true,message:existing?'Course details updated on the academy website.':'Course added to the academy website and enrollment form.'};
}

export async function setAcademyCourseAdmission(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const id=String(form.get('id')||''),open=String(form.get('open')||'')==='true';
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))return {error:'Choose a valid course.'};
 const admin=createAdminClient();
 const {data,error}=await admin.from('academy_courses').update({admissions_open:open,updated_at:new Date().toISOString()}).eq('id',id).select('title').maybeSingle();
 if(error||!data)return {error:'Could not update the course admission status. Apply migration 009 if needed.'};
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'academy_admission_status_changed',meta:{course_id:id,title:data.title,admissions_open:open}});
 revalidatePath('/admin');
 return {success:true,message:`Admissions ${open?'opened':'closed'} for ${data.title}.`};
}

export async function archiveAcademyCourse(form:FormData) {
 const {profile:adminProfile}=await requireRole('admin');
 const id=String(form.get('id')||'');
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))return {error:'Choose a valid course.'};
 const admin=createAdminClient();
 const {data,error}=await admin.from('academy_courses').update({is_active:false,admissions_open:false,updated_at:new Date().toISOString()}).eq('id',id).select('title').maybeSingle();
 if(error||!data)return {error:'Could not remove this course from the public catalog.'};
 await admin.from('activity_logs').insert({user_id:adminProfile.id,action:'academy_course_archived',meta:{course_id:id,title:data.title}});
 revalidatePath('/admin');
 return {success:true,message:`${data.title} was removed from the public cards and enrollment dropdown. Past applications are retained.`};
}

export async function saveEnrollmentFormConfig(form:FormData) {
 const {profile}=await requireRole('admin');
 const raw=String(form.get('config')||'');
 if(raw.length>60000)return {error:'The form configuration is too large. Remove some options or questions.'};
 let parsed:unknown;try{parsed=JSON.parse(raw)}catch{return {error:'The form configuration could not be read. Review your changes and try again.'};}
 const config=normalizeEnrollmentFormConfig(parsed);
 const fields=config.sections.flatMap(section=>section.fields);
 if(!fields.some(field=>field.id==='course'&&field.type==='select'))return {error:'Keep the required course selector in the enrollment form.'};
 for(const requiredId of ['accurate','policies','falseInfo','privacy'])if(!fields.some(field=>field.id===requiredId&&field.type==='checkbox'&&field.required))return {error:'Keep all four required declaration checkboxes so applications continue to record consent.'};
 if(fields.some(field=>field.type==='select'&&!field.options.length&&field.id!=='course'))return {error:'Every dropdown needs at least one option.'};
 if(fields.some(field=>!field.label.trim()))return {error:'Every question needs a label.'};
 const admin=createAdminClient();
 const {error}=await admin.from('academy_enrollment_form_config').upsert({id:'public',config,updated_by:profile.id,updated_at:new Date().toISOString()},{onConflict:'id'});
 if(error)return {error:'Could not publish the enrollment form. Apply migration 010_admin_editable_enrollment_form.sql first.'};
 await admin.from('activity_logs').insert({user_id:profile.id,action:'enrollment_form_updated',meta:{section_count:config.sections.length,question_count:fields.length}});
 revalidatePath('/admin');
 return {success:true,message:'Enrollment form published to the academy website.'};
}
