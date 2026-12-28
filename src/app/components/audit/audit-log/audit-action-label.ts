/** Opérations courantes, en français. Un code absent reste lisible grâce à `auditActionLabel`. */
export const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  LOGIN_SUCCEEDED: 'Connexion',
  LOGIN_FAILED: 'Connexion échouée',
  LOGIN_BLOCKED: 'Connexion bloquée après plusieurs échecs',
  LOGOUT: 'Déconnexion',
  ACCEPT_INVITATION: 'Activation d’un compte',
  USER_CHANGE_PASSWORD: 'Changement de mot de passe',
  REQUEST_PASSWORD_RESET: 'Mot de passe oublié demandé',
  CONFIRM_PASSWORD_RESET: 'Mot de passe réinitialisé',
  ESTABLISHMENT_ONBOARD: 'Création d’un établissement',
  ESTABLISHMENT_UPDATE: 'Modification de l’établissement',
  REGISTER_PARENT: 'Demande de création d’un compte parent',
  CONFIRM_PARENT_REGISTRATION: 'Activation d’un compte parent',
  ADMISSION_REVIEW: 'Décision sur une demande d’admission',
  ADMISSION_SETTINGS_UPDATE: 'Modification du dossier d’admission',
  GUARDIAN_ADMISSION_WRITE: 'Action d’un parent sur sa demande d’admission',
  ESTABLISHMENT_MODULE_UPDATE: 'Activation ou désactivation de modules',
  ESTABLISHMENT_DELETE: 'Fermeture ou réouverture d’un établissement',
  CAMPUS_CREATE: 'Création d’un campus',
  CAMPUS_UPDATE: 'Modification d’un campus',
  CAMPUS_DELETE: 'Archivage d’un campus',
  EMPLOYEE_CREATE: 'Ajout ou invitation d’un membre du personnel',
  EMPLOYEE_UPDATE: 'Modification d’un membre du personnel',
  EMPLOYEE_DELETE: 'Désactivation ou réactivation d’un membre du personnel',
  EMPLOYEE_ASSIGN_ROLES: 'Attribution de rôles à un membre du personnel',
  POSITION_CREATE: 'Création d’un poste',
  POSITION_UPDATE: 'Modification d’un poste',
  POSITION_DELETE: 'Désactivation d’un poste',
  POSITION_ASSIGN_ROLES: 'Attribution de rôles à un poste',
  ROLE_CREATE: 'Création d’un rôle',
  ROLE_UPDATE: 'Modification d’un rôle',
  PLATFORM_ROLE_CREATE: 'Création d’un rôle de la plateforme',
  PLATFORM_ROLE_UPDATE: 'Modification d’un rôle de la plateforme',
  STUDENT_CREATE: 'Création d’un dossier élève',
  STUDENT_UPDATE: 'Modification d’un dossier élève',
  STUDENT_DELETE: 'Archivage d’un dossier élève',
  STUDENT_STATUS_UPDATE: 'Changement de statut d’un élève',
  STUDENT_IMPORT: 'Import d’élèves',
  GUARDIAN_LINK: 'Ajout d’un parent ou tuteur',
  GUARDIAN_UPDATE: 'Modification d’un parent ou tuteur',
  GUARDIAN_UNLINK: 'Retrait d’un parent ou tuteur',
  ENROLLMENT_CREATE: 'Inscription d’un élève',
  ENROLLMENT_UPDATE: 'Changement de salle d’un élève',
  ENROLLMENT_CANCEL: 'Annulation d’une inscription',
  ENROLLMENT_CERTIFICATE_SEND: 'Envoi d’un certificat de scolarité',
  ACADEMIC_YEAR_CREATE: 'Création d’une année scolaire',
  ACADEMIC_YEAR_UPDATE: 'Modification d’une année scolaire',
  ACADEMIC_YEAR_DELETE: 'Archivage d’une année scolaire',
  ACADEMIC_PERIOD_CREATE: 'Création d’une période scolaire',
  ACADEMIC_PERIOD_UPDATE: 'Modification d’une période scolaire',
  ACADEMIC_PERIOD_DELETE: 'Archivage d’une période scolaire',
  SCHOOL_YEAR_ROLLOVER: 'Reprise de l’année précédente',
  SCHOOL_CLASS_CREATE: 'Création d’une classe ou d’une salle',
  SCHOOL_CLASS_UPDATE: 'Modification d’une classe ou d’une salle',
  SCHOOL_CLASS_DELETE: 'Archivage d’une classe ou d’une salle',
  SUBJECT_CREATE: 'Création d’une matière',
  SUBJECT_UPDATE: 'Modification d’une matière',
  SUBJECT_DELETE: 'Désactivation d’une matière',
  CLASS_SUBJECT_ASSIGN: 'Affectation d’une matière à une classe',
  CLASS_SUBJECT_UNASSIGN: 'Retrait d’une matière d’une classe',
  TIMETABLE_CREATE: 'Ajout à l’emploi du temps',
  TIMETABLE_UPDATE: 'Modification de l’emploi du temps',
  TIMETABLE_DELETE: 'Suppression dans l’emploi du temps',
  TIMETABLE_COPY: 'Copie d’un emploi du temps',
  ATTENDANCE_WRITE: 'Enregistrement de l’appel',
  LEARNING_CONTENT_CREATE: 'Création d’un cours ou devoir',
  LEARNING_CONTENT_UPDATE: 'Modification d’un cours ou devoir',
  LEARNING_CONTENT_PUBLISH: 'Publication d’un cours ou devoir',
  LEARNING_CONTENT_ARCHIVE: 'Archivage d’un cours ou devoir',
  TUITION_CREATE: 'Création d’un frais scolaire',
  TUITION_APPLY: 'Application d’un frais aux élèves',
  TUITION_FEE_TYPE_CREATE: 'Création d’un type de frais',
  TUITION_FEE_TYPE_UPDATE: 'Modification d’un type de frais',
  TUITION_FEE_TYPE_DELETE: 'Désactivation d’un type de frais',
  PAYMENT_RECORD: 'Encaissement d’un paiement',
  PAYMENT_REFUND: 'Remboursement ou annulation d’un paiement',
  PAYMENT_METHOD_UPDATE: 'Modification des moyens de paiement',
  PAYMENT_METHOD_DELETE: 'Désactivation d’un moyen de paiement',
  PAYMENT_PLAN_CREATE: 'Création d’un modèle de paiement',
  PAYMENT_PLAN_DELETE: 'Archivage d’un modèle de paiement',
  PAYMENT_SCHEDULE_READ: 'Calcul d’un échéancier',
  PAYMENT_SCHEDULE_UPDATE: 'Modification d’un échéancier',
  PAYMENT_REMINDER_UPDATE: 'Modification des rappels de paiement',
  LICENSE_OFFER_CREATE: 'Création d’une offre de licence',
  LICENSE_ASSIGN: 'Attribution d’une licence',
  LICENSE_SUSPEND: 'Suspension d’une licence',
  LICENSE_REACTIVATE: 'Réactivation d’une licence',
  LICENSE_END: 'Fin d’une licence',
  ANNOUNCEMENT_CREATE: 'Création d’une annonce',
  ANNOUNCEMENT_UPDATE: 'Modification d’une annonce',
  ANNOUNCEMENT_PUBLISH: 'Publication d’une annonce',
  ANNOUNCEMENT_ARCHIVE: 'Archivage d’une annonce',
  CONVERSATION_CREATE: 'Nouvelle conversation',
  CONVERSATION_REPLY: 'Réponse dans une conversation',
  CONVERSATION_READ: 'Lecture d’une conversation',
  CONVERSATION_CLOSE: 'Fermeture d’une conversation',
  COMMUNICATION_READ_SELF: 'Lecture d’une annonce',
  GUARDIAN_READ_CHILDREN: 'Message d’un parent ou tuteur',
  REMOTE_SESSION_CREATE: 'Création d’une séance à distance',
  REMOTE_SESSION_UPDATE: 'Modification d’une séance à distance',
  REMOTE_SESSION_CANCEL: 'Annulation d’une séance à distance',
  REMOTE_SESSION_ATTENDANCE_WRITE: 'Présences d’une séance à distance',
  SUBSCRIPTION_CREATE: 'Création d’un abonnement',
  SUBSCRIPTION_UPDATE: 'Suspension, reprise ou résiliation d’un abonnement',
  SAAS_INVOICE_CREATE: 'Émission ou annulation d’une facture d’abonnement',
  SAAS_PAYMENT_RECORD: 'Règlement d’une facture d’abonnement'
};

const VERBS: Readonly<Record<string, string>> = {
  CREATE: 'Création', UPDATE: 'Modification', DELETE: 'Suppression ou archivage', ARCHIVE: 'Archivage',
  CANCEL: 'Annulation', PUBLISH: 'Publication', ASSIGN: 'Affectation', READ: 'Consultation', WRITE: 'Enregistrement',
  RECORD: 'Enregistrement', SEND: 'Envoi', CLOSE: 'Fermeture'
};

/** Libellé français connu, sinon « Création (webhook endpoint) » ou le nom technique en mots séparés. */
export function auditActionLabel(action: string): string {
  const known = AUDIT_ACTION_LABELS[action];
  if (known) return known;
  const words = action.replace(/([a-z0-9])([A-Z])/g, '$1_$2').split(/[_\s]+/).filter(Boolean);
  const verb = VERBS[words.at(-1)?.toUpperCase() ?? ''];
  if (verb && words.length > 1) return `${verb} (${words.slice(0, -1).join(' ').toLowerCase()})`;
  return words.length ? `Opération : ${words.join(' ').toLowerCase()}` : 'Opération non précisée';
}

/** Opérations sans établissement : elles ne figurent que dans le journal de la plateforme. */
const PLATFORM_ONLY = new Set(['LOGIN_SUCCEEDED', 'LOGIN_FAILED', 'LOGIN_BLOCKED', 'LOGOUT', 'ACCEPT_INVITATION', 'USER_CHANGE_PASSWORD', 'REQUEST_PASSWORD_RESET', 'CONFIRM_PASSWORD_RESET',
  'PLATFORM_ROLE_CREATE', 'PLATFORM_ROLE_UPDATE', 'LICENSE_OFFER_CREATE', 'ESTABLISHMENT_ONBOARD', 'ESTABLISHMENT_MODULE_UPDATE']);

/** Choix du filtre, par ordre alphabétique du libellé. */
export const AUDIT_ACTION_OPTIONS = Object.entries(AUDIT_ACTION_LABELS)
  .map(([code, label]) => ({ code, label, platformOnly: PLATFORM_ONLY.has(code) }))
  .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
