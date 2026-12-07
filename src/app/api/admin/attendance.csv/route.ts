import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import type { AttendanceReportRow } from '@/lib/attendance';

function csv(value: unknown) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const { supabase } = await requireRole('admin');
  const params = request.nextUrl.searchParams;
  const from = params.get('from');
  const to = params.get('to');
  const batch = params.get('batch');
  const student = params.get('student');
  const classId = params.get('class');
  let query = supabase.rpc('attendance_report', { p_limit: 10000 }).order('scheduled_at', { ascending: false }).limit(10000);

  if (from && /^\d{4}-\d\d-\d\d$/.test(from) && !Number.isNaN(Date.parse(from))) query = query.gte('scheduled_at', `${from}T00:00:00.000Z`);
  if (to && /^\d{4}-\d\d-\d\d$/.test(to) && !Number.isNaN(Date.parse(to))) query = query.lt('scheduled_at', `${to}T23:59:59.999Z`);
  if (student && /^[0-9a-f-]{36}$/i.test(student)) query = query.eq('student_id', student);
  if (classId && /^[0-9a-f-]{36}$/i.test(classId)) query = query.eq('class_id', classId);
  if (batch && /^[0-9a-f-]{36}$/i.test(batch)) query = query.eq('batch_id', batch);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Could not export attendance.' }, { status: 500 });
  const records = (data || []) as AttendanceReportRow[];
  const lines = [
    ['Student', 'Application ID', 'Class', 'Batch', 'Scheduled at', 'Attendance', 'Joined at'].map(csv).join(','),
    ...records.map((row) => [row.student_name, row.application_id, row.class_title, row.batch_name, row.scheduled_at, row.attendance_status, row.joined_at].map(csv).join(',')),
  ];

  return new NextResponse(lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mn-tech-attendance.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
