export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'UNCLE' | 'AUNT' | 'SIBLING' | 'OTHER';
export const GUARDIAN_RELATIONSHIPS: Readonly<Record<GuardianRelationship,string>> = {FATHER:'Père',MOTHER:'Mère',UNCLE:'Oncle',AUNT:'Tante',SIBLING:'Frère / sœur',OTHER:'Autre'};
export interface Guardian {
  phone?: string | null;
  postalAddress?: string | null;
  relationship?: GuardianRelationship | null;
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Faux tant que le tuteur n’a pas activé son accès parent. */
  accountActive?: boolean;
}

export type LinkGuardianRequest = Pick<Guardian, 'firstName' | 'lastName' | 'email' | 'phone' | 'postalAddress' | 'relationship'>;

/**
 * Modification partielle : au moins un champ, un champ absent conserve sa valeur.
 * Nom et e-mail valent pour tous les enfants du tuteur ; téléphone, adresse et relation
 * ne concernent que cet élève et une chaîne vide les efface.
 */
export type UpdateGuardianRequest = Partial<Pick<Guardian, 'firstName' | 'lastName' | 'email' | 'phone' | 'postalAddress' | 'relationship'>>;

/** Refus serveur d'une modification d'identité ou d'un renvoi d'invitation, renvoyé en 409 sans rien enregistrer. */
export type GuardianConflictCode = 'GUARDIAN_EMAIL_LOCKED' | 'GUARDIAN_EMAIL_IN_USE' | 'GUARDIAN_SHARED' | 'GUARDIAN_ACCESS_ACTIVE' | 'GUARDIAN_EMAIL_MISSING';

export const GUARDIAN_CONFLICT_MESSAGES: Readonly<Record<GuardianConflictCode, string>> = {
  GUARDIAN_EMAIL_LOCKED: 'Ce tuteur a un compte : son e-mail est son identifiant de connexion.',
  GUARDIAN_EMAIL_IN_USE: 'Cette adresse appartient à un autre tuteur ou compte.',
  GUARDIAN_SHARED: 'Ce tuteur a un enfant dans une autre école : son nom et son e-mail sont bloqués.',
  GUARDIAN_ACCESS_ACTIVE: 'Ce tuteur a déjà activé son compte : aucun e-mail n’est nécessaire.',
  GUARDIAN_EMAIL_MISSING: 'Ce tuteur n’a pas d’adresse e-mail : ajoutez-la pour lui envoyer l’activation.'
};

export interface GuardianLink {
  guardian: Guardian;
  accessStatus: 'INVITATION_SENT' | 'ACCESS_ALREADY_ACTIVE';
}

export interface GuardianChild {
  id: string;
  establishmentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
}

export interface AcceptGuardianInvitationRequest {
  token: string;
  password: string;
}
