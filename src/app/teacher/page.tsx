import { requireRole } from '@/lib/auth';
import { saveClass, deleteClass, setAttendanceStatus } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { academyDateTimeInput, formatAcademyDateTime } from '@/lib/dates';
import type { AttendanceReportRow } from '@/lib/attendance';
import { Dashboard, Empty, PageHeader, Panel, Stat } from '@/components/dashboard';

export default async function TeacherPage() {
  const { supabase, profile } = await requireRole('teacher');
  const [batches, students, classes, attendance] = await Promise.all([
    supabase.from('batches').select('id,name,description').eq('teacher_id', profile.id).eq('is_active', true).order('name'),
    supabase.from('profiles').select('id,full_name,email,application_id,status,batch_id').eq('role', 'student').order('full_name'),
    supabase.from('classes').select('id,title,batch_id,scheduled_at,status,meeting_link').order('scheduled_at', { ascending: false }).limit(80),
    supabase.rpc('attendance_report', { p_limit: 500 }).order('scheduled_at', { ascending: false }).limit(500),
  ]);

  const batchRows = batches.data || [];
  const mine = (students.data || []).filter((student) => batchRows.some((batch) => batch.id === student.batch_id));
  const classRows = classes.data || [];
  const upcomingLive = classRows.filter((row) => row.status === 'upcoming' || row.status === 'live');
  const attRows = (attendance.data || []) as AttendanceReportRow[];

  return (
    <Dashboard name={profile.full_name} role="teacher" active="Overview">
      <PageHeader title={`Welcome, ${profile.full_name.split(' ')[0]}`} subtitle="Your batches, live sessions and student check-ins." />
      <div className="stats">
        <Stat label="Assigned batches" value={batchRows.length} icon="▦" />
        <Stat label="My students" value={mine.length} icon="♙" />
        <Stat label="Upcoming & live classes" value={upcomingLive.length} icon="▤" />
      </div>

      <section id="batches">
        <Panel title="My batches" meta="Assigned by academy admin">
          <div className="class-list">
            {batchRows.map((batch) => (
              <article className="class-card" key={batch.id}>
                <span className="badge active">Active</span>
                <h3>{batch.name}</h3>
                <p>{batch.description || 'Course batch'}</p>
                <p>{mine.filter((student) => student.batch_id === batch.id).length} enrolled students</p>
              </article>
            ))}
            {!batchRows.length && <Empty>No batches have been assigned yet.</Empty>}
          </div>
        </Panel>
      </section>

      <section>
        <Panel title="Add a class" meta="Schedule a new session for one of your batches">
          {batchRows.length ? <ActionForm action={saveClass} className="split-form">
            <label>Title<input name="title" required maxLength={120} /></label>
            <label>Batch<select name="batch_id" required>{batchRows.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
            <label>Date and time<input name="scheduled_at" type="datetime-local" required /></label>
            <label>Meeting URL<input name="meeting_link" type="url" required placeholder="https://…" /></label>
            <label>Status<select name="status"><option value="upcoming">Upcoming</option><option value="live">Live</option><option value="completed">Completed</option></select></label>
          </ActionForm> : <Empty>Create an active batch assignment before scheduling a class.</Empty>}
        </Panel>
      </section>

      <section id="upcoming-classes">
        <Panel title="Upcoming & live classes" meta="Your next teaching sessions">
          <div className="class-list">
            {upcomingLive.map((row) => (
              <article className="class-card" key={row.id}>
                <span className={`badge ${row.status}`}>{row.status}</span>
                <h3>{row.title}</h3>
                <p>{formatAcademyDateTime(row.scheduled_at)}</p>
                <p>{batchRows.find((batch) => batch.id === row.batch_id)?.name || 'Assigned batch'}</p>
                <a href={row.meeting_link} target="_blank" rel="noreferrer">Open class ↗</a>
              </article>
            ))}
            {!upcomingLive.length && <Empty>No upcoming or live classes are scheduled.</Empty>}
          </div>
        </Panel>
      </section>

      <section id="classes">
        <Panel title="Class history & management" meta="Completed, upcoming and live classes for your assigned batches">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Class</th><th>Batch</th><th>Date</th><th>Status</th><th>Meeting link</th><th>Action</th></tr></thead>
              <tbody>{classRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.title}</td>
                  <td>{batchRows.find((batch) => batch.id === row.batch_id)?.name || 'Assigned batch'}</td>
                  <td>{formatAcademyDateTime(row.scheduled_at)}</td>
                  <td><span className={`badge ${row.status}`}>{row.status}</span></td>
                  <td><a href={row.meeting_link} target="_blank" rel="noreferrer">Open ↗</a></td>
                  <td>
                    <details>
                      <summary>Edit</summary>
                      <ActionForm action={saveClass} submitLabel="Update class" className="split-form">
                        <input type="hidden" name="id" value={row.id} />
                        <label>Title<input name="title" defaultValue={row.title} required /></label>
                        <label>Batch<select name="batch_id" defaultValue={row.batch_id}>{batchRows.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
                        <label>Date and time<input name="scheduled_at" type="datetime-local" defaultValue={academyDateTimeInput(row.scheduled_at)} required /></label>
                        <label>Meeting URL<input name="meeting_link" type="url" defaultValue={row.meeting_link} required /></label>
                        <label>Status<select name="status" defaultValue={row.status}><option value="upcoming">Upcoming</option><option value="live">Live</option><option value="completed">Completed</option></select></label>
                      </ActionForm>
                    </details>
                    <ActionForm action={deleteClass} submitLabel="Delete" compact><input type="hidden" name="id" value={row.id} /></ActionForm>
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!classRows.length && <Empty>No classes scheduled yet.</Empty>}
          </div>
        </Panel>
      </section>

      <section id="attendance">
        <Panel title="Class attendance" meta="Present and absent · assigned batches">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Student</th><th>Class</th><th>Batch</th><th>Scheduled</th><th>Status</th><th>Joined at</th><th>Update</th></tr></thead>
              <tbody>{attRows.map((row) => (
                <tr key={`${row.class_id}:${row.student_id}`}>
                  <td>{row.student_name}</td><td>{row.class_title}</td><td>{row.batch_name}</td><td>{formatAcademyDateTime(row.scheduled_at)}</td>
                  <td><span className={`badge ${row.attendance_status}`}>{row.attendance_status}</span></td>
                  <td>{row.joined_at ? formatAcademyDateTime(row.joined_at) : '—'}</td>
                  <td><ActionForm action={setAttendanceStatus} submitLabel="Update" compact><input type="hidden" name="class_id" value={row.class_id} /><input type="hidden" name="student_id" value={row.student_id} /><select name="status" defaultValue={row.attendance_status}><option value="present">Present</option><option value="absent">Absent</option></select></ActionForm></td>
                </tr>
              ))}</tbody>
            </table>
            {attendance.error ? <p className="alert error">Attendance report is unavailable. Please ensure migration 004_attendance_report.sql has been applied.</p> : !attRows.length && <Empty>Attendance will appear when a class is completed.</Empty>}
          </div>
        </Panel>
      </section>

      <section>
        <Panel title="My students">
          <div className="table-wrap">
            <table><thead><tr><th>Name</th><th>Application ID</th><th>Batch</th><th>Status</th></tr></thead>
              <tbody>{mine.map((student) => <tr key={student.id}><td>{student.full_name}<br /><small>{student.email}</small></td><td>{student.application_id}</td><td>{batchRows.find((batch) => batch.id === student.batch_id)?.name}</td><td><span className={`badge ${student.status}`}>{student.status}</span></td></tr>)}</tbody>
            </table>
            {!mine.length && <Empty>No students in your batches yet.</Empty>}
          </div>
        </Panel>
      </section>
    </Dashboard>
  );
}
