/** Modules que la plateforme peut couper pour une école ; mêmes codes que `SchoolModule` côté serveur. */
export type SchoolModule = 'TUITION' | 'ATTENDANCE' | 'LEARNING_CONTENT' | 'REMOTE_SESSIONS' | 'TIMETABLE' | 'GRADES' | 'EXAMS'
  | 'COMMUNICATION' | 'PARENT_PORTAL' | 'MULTI_CAMPUS' | 'STUDENT_IMPORT' | 'STUDENT_REPORTS' | 'ADMISSIONS';

export interface SchoolModuleState {
  module: SchoolModule;
  enabled: boolean;
  /** L'offre de licence active inclut le module ; sinon l'activer ne suffit pas. */
  licensed: boolean;
}

export interface SchoolModules {
  establishmentId: string;
  establishmentCode: string;
  establishmentName: string;
  modules: SchoolModuleState[];
}

export interface UpdateSchoolModulesRequest {
  establishmentIds: string[];
  enabledModules: SchoolModule[];
  disabledModules: SchoolModule[];
}

export const MAX_SCHOOLS_PER_UPDATE = 200;

export const SCHOOL_MODULES: readonly { code: SchoolModule; label: string; hint: string }[] = [
  { code: 'TUITION', label: 'Finances', hint: 'Frais, encaissements et échéances. Les inscriptions restent possibles, sans frais ; une inscription ne peut plus être annulée.' },
  { code: 'STUDENT_REPORTS', label: 'Rapports élèves', hint: 'Rapports financiers des élèves. Exige aussi le module Finances.' },
  { code: 'ATTENDANCE', label: 'Présences et absences', hint: 'Feuilles d’appel et historique des présences.' },
  { code: 'TIMETABLE', label: 'Emploi du temps', hint: 'Emplois du temps des salles.' },
  { code: 'GRADES', label: 'Notes et bulletins', hint: 'Évaluations, moyennes et bulletins publiés aux parents.' },
  { code: 'EXAMS', label: 'Examens officiels', hint: 'Sessions, dossiers des candidats et résultats.' },
  { code: 'LEARNING_CONTENT', label: 'Cours et devoirs', hint: 'Leçons, devoirs et pièces jointes.' },
  { code: 'REMOTE_SESSIONS', label: 'Séances à distance', hint: 'Visioconférences programmées par classe.' },
  { code: 'COMMUNICATION', label: 'Annonces et messages', hint: 'Annonces de l’école et conversations avec les familles.' },
  { code: 'PARENT_PORTAL', label: 'Espace parent', hint: 'Suivi des enfants par les parents et tuteurs.' },
  { code: 'ADMISSIONS', label: 'Admissions', hint: 'Demandes en ligne des parents et dossier des nouveaux élèves.' },
  { code: 'STUDENT_IMPORT', label: 'Import d’élèves', hint: 'Import d’élèves depuis un fichier CSV.' },
  { code: 'MULTI_CAMPUS', label: 'Campus', hint: 'Gestion de plusieurs campus.' }
];

/** Permissions retirées avec chaque module, comme dans l'énumération `SchoolModule` du serveur. */
const PERMISSION_PREFIXES: readonly (readonly [string, SchoolModule])[] = [
  ['can_tuition_', 'TUITION'], ['can_payment_', 'TUITION'], ['can_attendance_', 'ATTENDANCE'],
  ['can_learning_content_', 'LEARNING_CONTENT'], ['can_remote_session_', 'REMOTE_SESSIONS'], ['can_timetable_', 'TIMETABLE'], ['can_grade_', 'GRADES'], ['can_exam_', 'EXAMS'],
  ['can_announcement_', 'COMMUNICATION'], ['can_conversation_', 'COMMUNICATION'], ['can_campus_', 'MULTI_CAMPUS'],
  ['can_admission_', 'ADMISSIONS'], ['can_student_import', 'STUDENT_IMPORT'], ['can_student_report_', 'STUDENT_REPORTS']
];

export function permissionModule(permission: string): SchoolModule | null {
  return PERMISSION_PREFIXES.find(([prefix]) => permission.startsWith(prefix))?.[1] ?? null;
}
