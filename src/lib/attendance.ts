export type AttendanceReportRow = {
  class_id: string;
  student_id: string;
  class_title: string;
  batch_id: string;
  batch_name: string;
  student_name: string;
  application_id: string | null;
  scheduled_at: string;
  attendance_status: 'present' | 'absent';
  joined_at: string | null;
};
