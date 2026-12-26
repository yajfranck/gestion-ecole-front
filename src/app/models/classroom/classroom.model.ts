export interface Classroom {
  id: string;
  establishmentId: string;
  academicYearId: string;
  schoolClassId: string;
  code: string;
  name: string;
  maxStudents: number;
  enabled: boolean;
  /** Calculés par le serveur avec la règle de son contrôle de capacité ; null seulement en prévisualisation de reprise. */
  occupiedSeats?: number | null;
  remainingSeats?: number | null;
  campusId?: string | null;
  campusName?: string | null;
}

export type ClassroomRequest = Pick<Classroom, 'code' | 'name' | 'maxStudents'> & {
  /** Exige l'option « plusieurs campus » ; absent : inchangé. */
  campusId?: string;
  /** Modification seulement : retire le campus de la salle ; ne se combine pas avec `campusId`. */
  clearCampus?: true;
};
