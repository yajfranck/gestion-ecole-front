/** Niveau permanent de l'établissement ; les compteurs dépendent de l'année demandée. */
export interface SchoolClass {
  id: string;
  establishmentId: string;
  code: string;
  name: string;
  series?: string | null;
  enabled: boolean;
  classroomCount: number;
  totalCapacity: number;
  enrolledStudentCount: number;
  /** Inscrits de l'année sans salle ; 0 sans academicYearId. */
  unassignedStudentCount?: number;
}

export type SchoolClassRequest = Pick<SchoolClass, 'code' | 'name' | 'series'>;

export type CreateSchoolClassRequest = SchoolClassRequest;

export interface CreateSchoolClassesRequest {
  classes: CreateSchoolClassRequest[];
}
