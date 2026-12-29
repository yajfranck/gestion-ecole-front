import type { StudentStatus } from './student-status.model';

export type StudentGender = 'MALE' | 'FEMALE';

export const STUDENT_GENDER_LABELS: Readonly<Record<StudentGender, string>> = { FEMALE: 'Féminin', MALE: 'Masculin' };

/** Champs de la fiche modifiables par l'école. */
export type StudentProfile = Pick<Student, 'firstName' | 'lastName' | 'healthNotes' | 'dateOfBirth' | 'gender' | 'placeOfBirth' | 'nationalStudentNumber'>;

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
  gender?: StudentGender | null;
  placeOfBirth?: string | null;
  /** Matricule attribué par l'État, distinct du numéro interne `studentNumber`. */
  nationalStudentNumber?: string | null;
}
