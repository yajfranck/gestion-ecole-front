export interface Student {
  id: string;
  establishmentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  enabled: boolean;
  healthNotes?: string | null;
  dateOfBirth?: string | null;
}
