import { loginTeacher } from '@/app/actions';
import { StaffLogin } from '@/components/staff-login';
export const dynamic='force-dynamic';
export default function TeacherLogin({searchParams}:{searchParams:{error?:string}}){return <StaffLogin role="Teacher" action={loginTeacher} error={searchParams.error}/>;}
