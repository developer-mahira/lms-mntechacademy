import { setAttendanceStatus } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { Empty } from '@/components/dashboard';
import { formatAcademyDateTime } from '@/lib/dates';
import type { AttendanceReportRow } from '@/lib/attendance';

type BatchOption = { id: string; name: string };

export function AttendanceByBatch({
  batches,
  rows,
  error,
}: {
  batches: BatchOption[];
  rows: AttendanceReportRow[];
  error?: boolean;
}) {
  return (
    <div className="attendance-batch-list">
      {error && <p className="alert error">Attendance report is unavailable. Please ensure database migration 004_attendance_report.sql has been applied.</p>}
      {batches.map((batch) => {
        const batchRows = rows.filter((row) => row.batch_id === batch.id);
        const presentCount = batchRows.filter((row) => row.attendance_status === 'present').length;
        const absentCount = batchRows.length - presentCount;

        return (
          <details className="attendance-batch" name="attendance-batches" key={batch.id}>
            <summary className="attendance-batch-summary">
              <span className="attendance-batch-name">{batch.name}</span>
              <span className="attendance-counts">
                <span>{batchRows.length} records</span>
                <span className="attendance-present-count">{presentCount} present</span>
                <span className="attendance-absent-count">{absentCount} absent</span>
              </span>
            </summary>
            {batchRows.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Student</th><th>Class</th><th>Scheduled</th><th>Status</th><th>Joined at</th></tr></thead>
                  <tbody>{batchRows.map((row) => (
                    <tr key={`${row.class_id}:${row.student_id}`}>
                      <td>{row.student_name}</td>
                      <td>{row.class_title}</td>
                      <td>{formatAcademyDateTime(row.scheduled_at)}</td>
                      <td>
                        <span className={`badge ${row.attendance_status}`}>{row.attendance_status}</span>
                        <ActionForm action={setAttendanceStatus} submitLabel="Update" compact>
                          <input type="hidden" name="class_id" value={row.class_id} />
                          <input type="hidden" name="student_id" value={row.student_id} />
                          <select name="status" defaultValue={row.attendance_status}>
                            <option value="present">Present</option>
                            <option value="absent">Absent</option>
                          </select>
                        </ActionForm>
                      </td>
                      <td>{row.joined_at ? formatAcademyDateTime(row.joined_at) : '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <Empty>No attendance records for this batch yet.</Empty>}
          </details>
        );
      })}
      {!error && !batches.length && <Empty>No batches are assigned yet.</Empty>}
      {!error && batches.length > 0 && !rows.length && <p className="muted">Attendance will appear here after classes are completed.</p>}
    </div>
  );
}
