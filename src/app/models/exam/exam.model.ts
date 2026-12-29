export type ExamType = 'CEP' | 'BEPC' | 'PROBATOIRE' | 'BACCALAUREAT' | 'GCE_ORDINARY' | 'GCE_ADVANCED';
export type ExamResult = 'PENDING' | 'ADMITTED' | 'FAILED' | 'ABSENT';

export const EXAM_TYPES: { code: ExamType; label: string }[] = [
  { code: 'CEP', label: 'CEP' }, { code: 'BEPC', label: 'BEPC' }, { code: 'PROBATOIRE', label: 'Probatoire' },
  { code: 'BACCALAUREAT', label: 'Baccalauréat' }, { code: 'GCE_ORDINARY', label: 'GCE Ordinary Level' }, { code: 'GCE_ADVANCED', label: 'GCE Advanced Level' }
];
export const EXAM_RESULTS: { code: ExamResult; label: string }[] = [
  { code: 'PENDING', label: 'En attente' }, { code: 'ADMITTED', label: 'Admis' }, { code: 'FAILED', label: 'Refusé' }, { code: 'ABSENT', label: 'Absent' }
];

export interface ExamDocument { id: string | null; label: string }

export interface SaveExamSessionRequest {
  type: ExamType;
  name: string;
  registrationDeadline: string | null;
  startsOn: string | null;
  /** Type de frais suivi pour les candidats ; `null` : le type système « Frais d’examen ». */
  feeTypeId: string | null;
  documents: ExamDocument[];
}

export interface ExamSession extends SaveExamSessionRequest {
  id: string;
  feeTypeName: string | null;
  candidates: number;
  submitted: number;
  admitted: number;
  failed: number;
  absent: number;
}

export interface ExamStudent {
  id: string;
  studentNumber: string;
  nationalStudentNumber: string | null;
  firstName: string;
  lastName: string;
  gender: 'MALE' | 'FEMALE' | null;
  dateOfBirth: string | null;
  placeOfBirth: string | null;
  className: string | null;
  classroomName: string | null;
  activeEnrollment: boolean;
}

export interface UpdateExamCandidateRequest {
  receivedDocumentIds: string[];
  candidateNumber: string | null;
  center: string | null;
  series: string | null;
  submittedOn: string | null;
  result: ExamResult;
  mention: string | null;
}

/** `fees` : `null` sans droit de lire les frais. */
export interface ExamCandidate extends UpdateExamCandidateRequest {
  id: string;
  student: ExamStudent;
  fees: { currency: string; billed: number; paid: number }[] | null;
}

export type MissingExamInformation = 'DATE_OF_BIRTH' | 'PLACE_OF_BIRTH' | 'GENDER';

/** Dossier d'examen vu par le parent. `fees` : `null` si l'école n'utilise pas la scolarité. */
export interface GuardianExam {
  id: string;
  type: ExamType;
  name: string;
  registrationDeadline: string | null;
  startsOn: string | null;
  documents: { label: string; received: boolean }[];
  missingInformation: MissingExamInformation[];
  candidateNumber: string | null;
  center: string | null;
  series: string | null;
  submittedOn: string | null;
  result: ExamResult;
  mention: string | null;
  fees: { currency: string; billed: number; paid: number }[] | null;
}
