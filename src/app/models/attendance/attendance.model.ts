export type RecordedAttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';
export type AttendanceStatus = RecordedAttendanceStatus | 'NON_RENSEIGNE';

export interface AttendanceEntry {
  studentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  status: AttendanceStatus;
  absenceJustified: boolean;
  comment: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AttendanceSheet {
  establishmentId: string;
  academicYearId: string;
  schoolClassId: string;
  classroomId: string | null;
  date: string;
  presentCount: number;
  absentCount: number;
  /** Un retard n'est compté ni présent ni absent. */
  lateCount: number;
  unreportedCount: number;
  entries: AttendanceEntry[];
}

export interface AttendanceInput {
  studentId: string;
  status: RecordedAttendanceStatus;
  absenceJustified: boolean;
  comment: string | null;
  expectedUpdatedAt?: string;
}

/** Pointage d'une journée dans l'historique d'un élève. */
export type AttendanceHistoryEntry = Omit<AttendanceEntry, 'studentId' | 'studentNumber' | 'firstName' | 'lastName' | 'status'> & {
  date: string;
  status: RecordedAttendanceStatus;
};

export const ATTENDANCE_STATUS_LABELS: Readonly<Record<AttendanceStatus, string>> = {
  PRESENT: 'Présent',
  ABSENT: 'Absent',
  LATE: 'En retard',
  NON_RENSEIGNE: 'Non renseigné'
};
