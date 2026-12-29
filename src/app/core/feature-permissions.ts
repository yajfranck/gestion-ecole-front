import { PermissionRequirement } from './workspace-access.service';

// Accès aux fonctionnalités réellement utilisables. Les droits de mutation ne donnent
// jamais implicitement le droit de lire un catalogue ou une liste.
export const FEATURE_PERMISSIONS = {
  dashboard: 'can_dashboard_read',
  establishments: ['can_establishment_read', 'can_establishment_onboard'],
  settings: ['can_establishment_read', 'can_establishment_update', 'can_academic_year_read', 'can_academic_year_create'],
  students: 'can_student_read',
  employees: { any: ['can_employee_read', { all: ['can_employee_create', 'can_position_read'] }] },
  positions: ['can_position_read', 'can_position_create'],
  roles: { any: ['can_role_read', { all: ['can_role_create', 'can_permission_read'] }] },
  platformRoles: { any: ['can_platform_role_read', { all: ['can_platform_role_create', 'can_permission_read'] }] },
  permissions: 'can_permission_read',
  subjects: ['can_subject_read', 'can_subject_create'],
  classes: ['can_school_class_read', 'can_school_class_create'],
  enrollments: { any: ['can_enrollment_read', 'can_tuition_outstanding_read', { all: ['can_enrollment_create', 'can_student_read', 'can_school_class_read'] }, { all: ['can_student_create', 'can_student_read'] }, { all: ['can_guardian_link', 'can_guardian_read', 'can_student_read'] }] },
  enroll: { all: ['can_enrollment_create', 'can_student_read', 'can_school_class_read'] },
  calendar: ['can_academic_period_read', 'can_academic_period_create', 'can_academic_year_update', 'can_academic_year_delete', 'can_school_year_rollover'],
  // Les inscriptions ont leur propre rubrique : sans droit financier, celle-ci n'afficherait aucun onglet.
  finance: { any: ['can_payment_closing_create', 'can_payment_closing_read', 'can_payment_change_read', 'can_payment_plan_read', 'can_tuition_outstanding_read',
    'can_payment_schedule_read', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_tuition_fee_type_create',
    { all: ['can_tuition_create', 'can_tuition_fee_type_read'] }] },
  attendance: { all: ['can_attendance_read', 'can_school_class_read'] },
  grades: { all: ['can_grade_read', 'can_school_class_read'] },
  exams: { all: ['can_exam_read'] },
  learning: { all: ['can_learning_content_read', 'can_school_class_read'] },
  studentReports: { all: ['can_student_report_read', 'can_student_read', 'can_tuition_read'] },
  // L'import CSV crée élèves, inscriptions et liens tuteurs : le backend exige les quatre droits.
  studentImport: { all: ['can_student_import', 'can_student_create', 'can_enrollment_create', 'can_guardian_link'] },
  timetable: { all: ['can_timetable_read', 'can_school_class_read'] },
  license: 'can_license_read',
  admissions: 'can_admission_read',
  campuses: 'can_campus_read',
  auditLog: 'can_audit_event_read',
  platformAuditLog: 'can_platform_audit_event_read',
  announcements: 'can_announcement_read',
  conversations: 'can_conversation_read',
  receivedAnnouncements: 'can_communication_read_self',
  remoteSessions: 'can_remote_session_read',
  // Abonnement au logiciel, distinct des frais scolaires (`finance`).
  subscription: 'can_subscription_read',
  platformSubscriptions: 'can_subscription_read_all',
  platformModules: 'can_establishment_module_read',
  platformTechnicalAdmins: 'can_technical_admin_read',
  password: 'can_user_change_password'
} as const satisfies Record<string, PermissionRequirement>;

export interface PermissionNavItem {
  label: string;
  path: string[];
  permission: PermissionRequirement;
  exact?: boolean;
}

export const ESTABLISHMENT_NAVIGATION = [
  { label: 'Administration', items: [
    { label: 'Personnel', permission: FEATURE_PERMISSIONS.employees, path: ['team', 'employees'] },
    { label: 'Postes', permission: FEATURE_PERMISSIONS.positions, path: ['team', 'positions'] },
    { label: 'Rôles', permission: FEATURE_PERMISSIONS.roles, path: ['team', 'roles'] },
    { label: 'Permissions', permission: FEATURE_PERMISSIONS.permissions, path: ['team', 'permissions'] },
    { label: 'Abonnement', permission: FEATURE_PERMISSIONS.subscription, path: ['subscription'] },
    { label: 'Campus', permission: FEATURE_PERMISSIONS.campuses, path: ['campuses'] },
    { label: 'Journal d’activité', permission: FEATURE_PERMISSIONS.auditLog, path: ['audit-log'] }
  ] },
  { label: 'Référentiels et dossiers', items: [
    { label: 'Élèves', permission: FEATURE_PERMISSIONS.students, path: ['students'] },
    { label: 'Admissions', permission: FEATURE_PERMISSIONS.admissions, path: ['admissions'] },
    { label: 'Matières', permission: FEATURE_PERMISSIONS.subjects, path: ['referentials'] }
  ] },
  { label: 'Communication', items: [
    { label: 'Gestion des annonces', permission: FEATURE_PERMISSIONS.announcements, path: ['announcements'] },
    { label: 'Messages', permission: FEATURE_PERMISSIONS.conversations, path: ['conversations'] }
  ] }
] satisfies { label: string; items: PermissionNavItem[] }[];

export const YEAR_NAVIGATION: PermissionNavItem[] = [
  { label: 'Inscriptions', permission: FEATURE_PERMISSIONS.enrollments, path: ['enrollments'] },
  { label: 'Classes', permission: FEATURE_PERMISSIONS.classes, path: ['classes'] },
  { label: 'Emploi du temps', permission: FEATURE_PERMISSIONS.timetable, path: ['timetable'] },
  { label: 'Présences et absences', permission: FEATURE_PERMISSIONS.attendance, path: ['attendance'] },
  { label: 'Notes et bulletins', permission: FEATURE_PERMISSIONS.grades, path: ['grades'] },
  { label: 'Examens officiels', permission: FEATURE_PERMISSIONS.exams, path: ['exams'] },
  { label: 'Cours et devoirs', permission: FEATURE_PERMISSIONS.learning, path: ['learning'] },
  { label: 'Séances à distance', permission: FEATURE_PERMISSIONS.remoteSessions, path: ['remote-sessions'] },
  { label: 'Calendrier', permission: FEATURE_PERMISSIONS.calendar, path: ['calendar'] },
  { label: 'Finances', permission: FEATURE_PERMISSIONS.finance, path: ['finance'] },
  { label: 'Rapports élèves', permission: FEATURE_PERMISSIONS.studentReports, path: ['reports'] },
  { label: 'Import d’élèves', permission: FEATURE_PERMISSIONS.studentImport, path: ['student-imports'] }
];

/** Droits exigés par le formulaire d'encaissement. */
export const COLLECT_FEE_PERMISSION = { all: ['can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read'] } as const satisfies PermissionRequirement;

export const FINANCE_VIEW_PERMISSIONS = {
  // Liste des créances, ou encaissement direct pour un compte de caisse qui ne consulte pas les soldes.
  collections: { any: ['can_tuition_outstanding_read', COLLECT_FEE_PERMISSION] },
  models: { all: ['can_payment_plan_read', 'can_tuition_fee_type_read'] },
  changes: 'can_payment_change_read',
  closings: ['can_payment_closing_create', 'can_payment_closing_read'],
  online: ['can_tuition_read', 'can_payment_method_update'],
  installments: 'can_payment_schedule_read',
  fees: { any: ['can_tuition_read', { all: ['can_tuition_create', 'can_tuition_fee_type_read'] }] },
  history: { all: ['can_tuition_read', 'can_student_read'] },
  settings: ['can_tuition_fee_type_read', 'can_tuition_fee_type_create', 'can_tuition_read']
} as const satisfies Record<string, PermissionRequirement>;

/** Rubrique d'une URL d'établissement, avec le libellé de la navigation ; `null` sur la page de configuration. */
export function establishmentSection(url: string): { label: string; year: boolean } | null {
  const [, , , ...path] = url.split(/[?#]/)[0].split('/');
  if (path[0] === 'school-years') {
    const item = YEAR_NAVIGATION.find((entry) => entry.path[0] === path[2]);
    return item ? { label: item.label, year: true } : null;
  }
  const item = ESTABLISHMENT_NAVIGATION.flatMap((group): PermissionNavItem[] => group.items).find((entry) => entry.path.every((part, index) => path[index] === part));
  return item ? { label: item.label, year: false } : null;
}
