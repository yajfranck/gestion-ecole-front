export type LicenseFeature = 'SCHOOL_MANAGEMENT' | 'STUDENT_RECORDS' | 'PARENT_PORTAL' | 'TUITION' | 'ATTENDANCE' | 'LEARNING_CONTENT' | 'MULTI_CAMPUS';
export type LicenseState = 'UPCOMING' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';

export interface PlatformLicense {
  id: number;
  establishmentId: string;
  offerId: string;
  offerCode: string;
  offerName: string;
  validFrom: string;
  validUntil: string | null;
  suspendedAt: string | null;
  state: LicenseState;
  createdBy: string;
  createdAt: string;
}

export interface LicenseOffer {
  id: string;
  code: string;
  name: string;
  features: LicenseFeature[];
  enabled: boolean;
  createdAt: string;
}

export type CreateLicenseOfferRequest = Pick<LicenseOffer, 'code' | 'name' | 'features'>;

export const LICENSE_FEATURE_LABELS: Readonly<Record<LicenseFeature, string>> = {
  SCHOOL_MANAGEMENT: 'Classes, matières et emplois du temps',
  STUDENT_RECORDS: 'Dossiers élèves et inscriptions',
  PARENT_PORTAL: 'Portail parent',
  TUITION: 'Frais et paiements',
  ATTENDANCE: 'Présences',
  LEARNING_CONTENT: 'Cours et devoirs',
  MULTI_CAMPUS: 'Plusieurs campus'
};

export interface AssignLicenseRequest {
  offerId: string;
  validFrom?: string;
  validUntil?: string;
}

export interface LicenseEvent {
  id: number;
  licenseId: number;
  action: string;
  actor: string;
  details: string;
  createdAt: string;
}