import type { AcademicYear } from '../academic-year/academic-year.model';
import type { Classroom } from '../classroom/classroom.model';
import type { SchoolClass } from '../school-class/school-class.model';
import type { Subject } from '../subject/subject.model';
import type { TuitionFee, TuitionFeeType, TuitionPaymentMethod } from '../tuition/tuition.model';

export interface RolloverPreview {
  targetYear: AcademicYear;
  /** `null` : aucune année active ne se termine avant l'année cible. */
  sourceYear: AcademicYear | null;
  classrooms: { classroom: Classroom; schoolClass: SchoolClass; subjects: Subject[] }[];
  financeAvailable: boolean;
  fees: TuitionFee[];
  feeTypes: TuitionFeeType[];
  paymentMethods: TuitionPaymentMethod[];
}

export interface FeeOverride {
  dueDate?: string;
  feeTypeId?: string;
}

export interface RolloverRequest {
  sourceAcademicYearId: string;
  classroomIds: string[];
  includeAnnualFees: boolean;
  feeOverrides: Record<string, FeeOverride>;
}

export interface RolloverLink {
  sourceId: string;
  targetId: string;
  created: boolean;
}

export interface RolloverResult {
  sourceAcademicYearId: string;
  targetAcademicYearId: string;
  classes: RolloverLink[];
  classrooms: RolloverLink[];
  subjectAssignmentsCreated: number;
  skippedSubjectIds: string[];
  fees: RolloverLink[];
  createdBy: string;
}
