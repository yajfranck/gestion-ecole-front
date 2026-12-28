import { EstablishmentType } from '../establishment/establishment.model';
import { GuardianRelationship } from '../guardian/guardian.model';

export type AdmissionStatus = 'DRAFT' | 'SUBMITTED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'AWAITING_PAYMENT' | 'INVITED' | 'JOINED' | 'WITHDRAWN';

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

/** Classe active que l'école propose aux parents. */
export interface AdmissionClass {
  id: string;
  name: string;
  series: string | null;
}

export interface AdmissionSchoolDetail {
  school: AdmissionSchool;
  file: AdmissionFile;
  classes: AdmissionClass[];
  /** Téléphone du compte parent, absent des comptes créés avant ce champ. */
  guardianPhone: string | null;
}

export interface AdmissionDetails {
  childFirstName: string;
  childLastName: string;
  childDateOfBirth: string;
  requestedClassId: string;
  relationship: GuardianRelationship;
  phone: string;
  message: string | null;
}

export interface Admission extends Omit<AdmissionDetails, 'requestedClassId'> {
  /** Absent des demandes saisies avant le choix dans la liste de l'école. */
  requestedClassId: string | null;
  /** Libellé de la classe au moment du choix. */
  requestedLevel: string;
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
  classes: AdmissionClass[];
  documents: AdmissionDocument[];
  /** Premier frais de chaque année proposée ; côté parent, vide hors attente de paiement. */
  requiredFees: AdmissionRequiredFee[];
}

/** Premier frais requis, à régler en principe avant l'invitation du parent. */
export interface AdmissionRequiredFee {
  academicYearId: string;
  academicYearName: string;
  feeTypeId: string;
  feeTypeName: string;
  name: string;
  amount: number;
  balance: number;
  currency: string;
  /** L'élève doit d'abord être inscrit en classe : le frais se règle pendant l'inscription. */
  enrollmentRequired: boolean;
  settled: boolean;
}

/** Parent d'un élève qui sera invité après le règlement du premier frais. */
export interface PendingAdmission {
  awaitingPayment: boolean;
  guardianName: string | null;
}

export interface ParentRegistration {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

interface StatusPresentation { parent: string; school: string; tone: string }

export const ADMISSION_STATUS: Readonly<Record<AdmissionStatus, StatusPresentation>> = {
  DRAFT: { parent: 'À envoyer', school: 'Brouillon', tone: 'status-warning' },
  SUBMITTED: { parent: 'Envoyée', school: 'À traiter', tone: 'status-info' },
  CHANGES_REQUESTED: { parent: 'À compléter', school: 'Complément demandé', tone: 'status-warning' },
  REJECTED: { parent: 'Refusée', school: 'Refusée', tone: 'status-danger' },
  AWAITING_PAYMENT: { parent: 'Paiement attendu', school: 'Paiement attendu', tone: 'status-warning' },
  INVITED: { parent: 'Invitation reçue', school: 'Parent invité', tone: 'status-success' },
  JOINED: { parent: 'École rejointe', school: 'Parent rattaché', tone: 'status-success' },
  WITHDRAWN: { parent: 'Retirée', school: 'Retirée', tone: 'status-neutral' }
};
