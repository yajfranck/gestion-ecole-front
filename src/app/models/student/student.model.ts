import type { StudentStatus } from './student-status.model';

export interface Student {
  id: string;
  establishmentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  enabled: boolean;
  /** Absent des listes de classe, qui ne portent que l'identité. */
  status?: StudentStatus;
  healthNotes?: string | null;
  dateOfBirth?: string | null;
}
