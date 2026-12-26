/** Cycle scolaire du Cameroun (`EstablishmentType` du contrat). */
export type EstablishmentType =
  | 'MATERNELLE'
  | 'PRIMAIRE'
  | 'COLLEGE'
  | 'LYCEE'
  | 'NURSERY'
  | 'PRIMARY'
  | 'SECONDARY'
  | 'HIGH_SCHOOL';

/** Sous-système déduit des cycles par le serveur ; jamais envoyé. */
export type EducationSubsystem = 'FRANCOPHONE' | 'ANGLOPHONE';

export interface Establishment {
  id: string;
  code: string;
  name: string;
  /** Vide pour un établissement créé avant l'introduction des cycles. */
  types: EstablishmentType[];
  subsystems: EducationSubsystem[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EstablishmentReactivation extends Establishment {
  reactivatedEmployees: number;
  /** Désactivés avec l'école, mais dont le poste est désactivé : ils le restent. */
  skippedEmployees: number;
}

/** PATCH : chaque champ absent reste inchangé ; `types` remplace l'ensemble des cycles. */
export type UpdateEstablishmentRequest = Partial<Pick<Establishment, 'code' | 'name' | 'types'>>;

export interface EstablishmentAdministratorRequest {
  firstName: string;
  lastName: string;
  email: string;
}

export interface OnboardEstablishmentRequest {
  code: string;
  name: string;
  /** Au moins un cycle. */
  types: EstablishmentType[];
  administrator: EstablishmentAdministratorRequest;
}

export interface EstablishmentOnboardingResponse {
  establishment: Establishment;
  administratorInvitation: {
    employeeId: string;
    /** `ACCOUNT_LINKED` : compte existant rattaché, sans e-mail d’invitation. */
    status: 'INVITATION_SENT' | 'ACCOUNT_LINKED';
  };
}
