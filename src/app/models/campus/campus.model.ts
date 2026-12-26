export interface Campus {
  id: string;
  establishmentId: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** À la modification, un champ absent reste inchangé ; un texte vide efface adresse, ville ou téléphone. */
export interface CampusRequest {
  code: string;
  name: string;
  address?: string;
  city?: string;
  phone?: string;
}

/** Activité d'un campus pour une année ; `campusId` nul regroupe les salles sans campus. */
export interface CampusSummary {
  campusId: string | null;
  campusName: string | null;
  classroomCount: number;
  capacity: number | null;
  enrolledCount: number;
}
