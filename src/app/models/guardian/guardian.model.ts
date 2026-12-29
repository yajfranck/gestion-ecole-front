export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'UNCLE' | 'AUNT' | 'SIBLING' | 'OTHER';
export const GUARDIAN_RELATIONSHIPS: Readonly<Record<GuardianRelationship,string>> = {FATHER:'Père',MOTHER:'Mère',UNCLE:'Oncle',AUNT:'Tante',SIBLING:'Frère / sœur',OTHER:'Autre'};
export interface Guardian {
  phone?: string | null;
  postalAddress?: string | null;
  relationship?: GuardianRelationship | null;
  id: string;
  firstName: string;
  lastName: string;
  /** `null` pour un tuteur connu seulement par son téléphone. */
  email: string | null;
  /** Faux tant que le tuteur n’a pas activé son accès parent. */
  accountActive?: boolean;
}

/** `email` vide : le numéro de mobile, alors obligatoire, identifie le tuteur. */
export type LinkGuardianRequest = { email: string } & Pick<Guardian, 'firstName' | 'lastName' | 'phone' | 'postalAddress' | 'relationship'>;

/**
 * Modification partielle : au moins un champ, un champ absent conserve sa valeur.
 * Nom et e-mail valent pour tous les enfants du tuteur ; téléphone, adresse et relation
 * ne concernent que cet élève et une chaîne vide les efface.
 */
export type UpdateGuardianRequest = Partial<Pick<Guardian, 'firstName' | 'lastName' | 'email' | 'phone' | 'postalAddress' | 'relationship'>>;

/** Refus serveur d'une modification d'identité ou d'un renvoi d'invitation, renvoyé en 409 sans rien enregistrer. */
export type GuardianConflictCode = 'GUARDIAN_EMAIL_LOCKED' | 'GUARDIAN_EMAIL_IN_USE' | 'GUARDIAN_SHARED' | 'GUARDIAN_ACCESS_ACTIVE' | 'GUARDIAN_EMAIL_MISSING' | 'GUARDIAN_PHONE_MISSING' | 'PHONE_IN_USE' | 'PHONE_LOGIN_UNAVAILABLE';

export const GUARDIAN_CONFLICT_MESSAGES: Readonly<Record<GuardianConflictCode, string>> = {
  GUARDIAN_EMAIL_LOCKED: 'Ce tuteur a un compte : son e-mail est son identifiant de connexion.',
  GUARDIAN_EMAIL_IN_USE: 'Cette adresse appartient à un autre tuteur ou compte.',
  GUARDIAN_SHARED: 'Ce tuteur a un enfant dans une autre école : son nom et son e-mail sont bloqués.',
  GUARDIAN_ACCESS_ACTIVE: 'Ce tuteur a déjà activé son compte : aucun e-mail n’est nécessaire.',
  GUARDIAN_EMAIL_MISSING: 'Ce tuteur n’a pas d’adresse e-mail : ajoutez-la pour lui envoyer l’activation.',
  GUARDIAN_PHONE_MISSING: 'Ce tuteur n’a pas de numéro de mobile valide : corrigez sa fiche.',
  PHONE_IN_USE: 'Ce numéro ouvre déjà le compte d’un autre parent.',
  PHONE_LOGIN_UNAVAILABLE: 'Aucun service SMS n’est configuré : la connexion par téléphone n’est pas disponible.'
};

/** Mobile camerounais à 9 chiffres ou numéro international. Le serveur refait ce contrôle. */
export function validMobile(value: string | null | undefined): boolean {
  const phone = (value ?? '').replace(/[\s().-]/g, '').replace(/^00/, '+');
  return /^(?:\+?237)?6\d{8}$/.test(phone) || /^\+(?!237)[1-9]\d{7,14}$/.test(phone);
}

/** Clé de rapprochement entre une saisie et la fiche enregistrée. */
export function guardianKey(value: { email: string | null; phone?: string | null }): string {
  return value.email?.trim().toLowerCase() || (value.phone ?? '').replace(/\D/g, '');
}

export interface GuardianLink {
  guardian: Guardian;
  accessStatus: 'INVITATION_SENT' | 'ACCESS_ALREADY_ACTIVE' | 'NO_PORTAL_ACCESS';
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
