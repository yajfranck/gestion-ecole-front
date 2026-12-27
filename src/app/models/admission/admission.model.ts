import { EstablishmentType } from '../establishment/establishment.model';
import { GuardianRelationship } from '../guardian/guardian.model';

export type AdmissionStatus = 'DRAFT' | 'SUBMITTED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'INVITED' | 'JOINED' | 'WITHDRAWN';

export interface AdmissionSchool {
  id: string;
  name: string;
  city: string | null;
  types: EstablishmentType[];
}

export interface AdmissionDocumentType {
  /** Absent pour une pièce qui vient d'être ajoutée. */
  id?: string | null;
  label: string;
  instructions: string | null;
  required: boolean;
}

/** Dossier demandé par une école pour un nouvel élève. */
export interface AdmissionFile {
  open: boolean;
  instructions: string | null;
  documentTypes: AdmissionDocumentType[];
}

export interface AdmissionSchoolDetail {
  school: AdmissionSchool;
  file: AdmissionFile;
}

export interface AdmissionDetails {
  childFirstName: string;
  childLastName: string;
  childDateOfBirth: string;
  requestedLevel: string;
  relationship: GuardianRelationship;
  phone: string;
  message: string | null;
}

export interface Admission extends AdmissionDetails {
  id: string;
  establishmentId: string;
  establishmentName: string;
  status: AdmissionStatus;
  guardianName: string;
  guardianEmail: string;
  schoolMessage: string | null;
  studentId: string | null;
  createdAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
}

export interface AdmissionDocument {
  id: string;
  documentTypeId: string;
  label: string;
  fileName: string;
  mediaType: string;
  size: number;
  uploadedAt: string;
}

export interface AdmissionDetail {
  request: Admission;
  file: AdmissionFile;
  documents: AdmissionDocument[];
}

export interface ParentRegistration {
  firstName: string;
  lastName: string;
  email: string;
}

interface StatusPresentation { parent: string; school: string; tone: string }

export const ADMISSION_STATUS: Readonly<Record<AdmissionStatus, StatusPresentation>> = {
  DRAFT: { parent: 'À envoyer', school: 'Brouillon', tone: 'status-warning' },
  SUBMITTED: { parent: 'Envoyée', school: 'À traiter', tone: 'status-info' },
  CHANGES_REQUESTED: { parent: 'À compléter', school: 'Complément demandé', tone: 'status-warning' },
  REJECTED: { parent: 'Refusée', school: 'Refusée', tone: 'status-danger' },
  INVITED: { parent: 'Invitation reçue', school: 'Parent invité', tone: 'status-success' },
  JOINED: { parent: 'École rejointe', school: 'Parent rattaché', tone: 'status-success' },
  WITHDRAWN: { parent: 'Retirée', school: 'Retirée', tone: 'status-neutral' }
};
