/** Import CSV d'élèves : asynchrone et tout ou rien, une seule erreur annule le fichier. */
export type StudentImportStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type StudentImportFailureCode = 'INVALID_ROWS' | 'ACCESS_DENIED' | 'INTERRUPTED' | 'INTERNAL_ERROR';

export type StudentImportErrorCode =
  | 'REQUIRED' | 'INVALID_VALUE' | 'TOO_MANY_COLUMNS' | 'UNKNOWN_CLASS' | 'AMBIGUOUS_CLASS'
  | 'CLASSROOM_REQUIRED' | 'CLASS_WITHOUT_CLASSROOM' | 'CLASSROOM_FULL' | 'DUPLICATE_IN_FILE'
  | 'STUDENT_ALREADY_EXISTS' | 'GUARDIAN_CONFLICT' | 'PAYMENT_PLAN_CONFLICT';

export interface StudentImportError {
  /** Numéro de ligne dans le fichier, en-tête compris. */
  line: number;
  /** `null` lorsque l'erreur concerne toute la ligne. */
  column: string | null;
  code: StudentImportErrorCode;
  message: string;
}

export interface StudentImport {
  id: string;
  establishmentId: string;
  academicYearId: string;
  status: StudentImportStatus;
  totalRows: number;
  importedCount: number;
  invitationCount: number;
  /** Peut encore évoluer juste après COMPLETED : les e-mails partent après l'enregistrement. */
  failedInvitationCount: number;
  failureCode: StudentImportFailureCode | null;
  requestedBy: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errors: StudentImportError[];
}

export const STUDENT_IMPORT_STATUSES: Readonly<Record<StudentImportStatus, string>> = {
  PENDING: 'En attente',
  PROCESSING: 'En cours',
  COMPLETED: 'Terminé',
  FAILED: 'Échec'
};

export const STUDENT_IMPORT_FAILURES: Readonly<Record<StudentImportFailureCode, string>> = {
  INVALID_ROWS: 'Des lignes sont à corriger. Aucun élève n’a été enregistré.',
  ACCESS_DENIED: 'Accès, licence ou ressource manquants au moment de l’exécution. Aucun élève n’a été enregistré.',
  INTERRUPTED: 'Le serveur s’est arrêté pendant l’import. Déposez à nouveau le fichier.',
  INTERNAL_ERROR: 'Erreur inattendue du serveur. Aucun élève n’a été enregistré.'
};

export const STUDENT_IMPORT_ERRORS: Readonly<Record<StudentImportErrorCode, string>> = {
  REQUIRED: 'Valeur obligatoire absente',
  INVALID_VALUE: 'Date, e-mail, type de tuteur ou longueur invalide',
  TOO_MANY_COLUMNS: 'Plus de valeurs que de colonnes',
  UNKNOWN_CLASS: 'Classe ou salle introuvable',
  AMBIGUOUS_CLASS: 'Plusieurs classes ou salles correspondent',
  CLASSROOM_REQUIRED: 'Classe à plusieurs salles : préciser la salle',
  CLASS_WITHOUT_CLASSROOM: 'Classe sans salle active',
  CLASSROOM_FULL: 'Capacité de la salle dépassée',
  DUPLICATE_IN_FILE: 'Élève présent deux fois dans le fichier',
  STUDENT_ALREADY_EXISTS: 'Élève déjà enregistré dans l’établissement',
  GUARDIAN_CONFLICT: 'E-mail du tuteur en conflit avec un autre tuteur ou compte',
  PAYMENT_PLAN_CONFLICT: 'Modalité de paiement à choisir, ou report à approuver : renseignez le motif d’approbation avant de relancer l’import'
};

/** Colonnes attendues, dans l'ordre du modèle proposé au téléchargement. */
export const STUDENT_IMPORT_COLUMNS = [
  { name: 'nom_eleve', required: true, rule: '100 caractères maximum' },
  { name: 'prenom_eleve', required: true, rule: '100 caractères maximum' },
  { name: 'date_naissance', required: false, rule: 'JJ/MM/AAAA ou AAAA-MM-JJ, aujourd’hui ou dans le passé' },
  { name: 'sexe', required: false, rule: 'M, F, masculin ou féminin' },
  { name: 'lieu_naissance', required: false, rule: '150 caractères maximum' },
  { name: 'matricule_national', required: false, rule: 'Lettres, chiffres, - et / ; unique dans l’établissement' },
  { name: 'classe', required: true, rule: 'Salle (« Sixième A »), ou classe si elle n’a qu’une salle active' },
  { name: 'nom_tuteur', required: true, rule: '100 caractères maximum' },
  { name: 'prenom_tuteur', required: true, rule: '100 caractères maximum' },
  { name: 'type_tuteur', required: false, rule: 'père, mère, oncle, tante, frère, sœur ou autre' },
  { name: 'email_tuteur', required: false, rule: 'Adresse valide ; sans elle, pas d’accès au portail' }
] as const;

export const STUDENT_IMPORT_MAX_ROWS = 500;
/** 1 Mo par fichier ; au-delà le serveur refuse le dépôt. */
export const STUDENT_IMPORT_MAX_BYTES = 1_000_000;
export const STUDENT_IMPORT_POLL_MS = 2000;
