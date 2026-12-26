export type CertificateDeliveryStatus = 'SENT' | 'FAILED' | 'NO_EMAIL';

export interface EnrollmentCertificateDeliveries {
  deliveries: { guardianId: string; status: CertificateDeliveryStatus }[];
}

export interface CertificateAvailability {
  available: boolean;
  reason: 'ENROLLMENT_NOT_ACTIVE' | 'REQUIRED_FEES_UNPAID' | null;
  /** Libellés des types de frais exigés et non soldés. */
  unpaidFeeTypes: string[];
}

/** Codes renvoyés en 409 par les certificats de scolarité. */
export const CERTIFICATE_CONFLICT_MESSAGES: Readonly<Record<string, string>> = {
  ENROLLMENT_NOT_ACTIVE: 'L’inscription de cet élève pour l’année est annulée : aucun certificat ne peut être délivré.',
  REQUIRED_FEES_UNPAID: 'Les frais exigés pour le certificat ne sont pas entièrement réglés.',
  GUARDIAN_EMAIL_MISSING: 'Aucun tuteur choisi n’a d’adresse e-mail. Complétez ses coordonnées ou téléchargez le certificat.'
};
