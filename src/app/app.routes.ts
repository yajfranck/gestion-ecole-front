import { FEATURE_PERMISSIONS as features } from './core/feature-permissions';
import { Routes } from '@angular/router';
import { schoolYearOnboardingGuard } from './core/school-year-onboarding.guard';
import { permissionGuard } from './core/permission.guard';
import { authGuard } from './core/auth.guard';
import { pendingChangesGuard } from './shared/pending-changes.service';

export const routes: Routes = [
	{ path: 'login', title: 'Connexion | Gestion École', loadComponent: () => import('./components/auth/login/login.component').then(module => module.LoginComponent) },
	{ path: 'login/phone', title: 'Connexion par SMS | Gestion École', loadComponent: () => import('./components/auth/phone-login/phone-login.component').then(module => module.PhoneLoginComponent) },
	{ path: 'accept-invitation', title: 'Activer mon compte | Gestion École', loadComponent: () => import('./components/auth/accept-invitation/accept-invitation.component').then(module => module.AcceptInvitationComponent) },
	{ path: 'accept-guardian-invitation', title: 'Activer mon accès parent | Gestion École', loadComponent: () => import('./components/auth/accept-invitation/accept-invitation.component').then(module => module.AcceptInvitationComponent), data: { invitationType: 'guardian' } },
	{ path: 'accept-admin-invitation', title: 'Activer mon accès administrateur | Gestion École', loadComponent: () => import('./components/auth/accept-invitation/accept-invitation.component').then(module => module.AcceptInvitationComponent), data: { invitationType: 'technical-admin' } },
	{ path: 'forgot-password', title: 'Mot de passe oublié | Gestion École', loadComponent: () => import('./components/auth/forgot-password/forgot-password.component').then(module => module.ForgotPasswordComponent) },
	{ path: 'reset-password', title: 'Nouveau mot de passe | Gestion École', loadComponent: () => import('./components/auth/accept-invitation/accept-invitation.component').then(module => module.AcceptInvitationComponent), data: { invitationType: 'password-reset' } },
	{ path: 'payment-return', title: 'Retour du paiement | Gestion École', loadComponent: () => import('./components/guardian/payment-return/payment-return.component').then(module => module.PaymentReturnComponent) },
	{ path: 'verification/:code', title: 'Vérifier un document | Gestion École', loadComponent: () => import('./components/documents/document-verification/document-verification.component').then(module => module.DocumentVerificationComponent) },
	{ path: 'register', title: 'Créer un compte parent | Gestion École', loadComponent: () => import('./components/auth/register/register.component').then(module => module.RegisterComponent) },
	{ path: 'register/confirm', title: 'Choisir mon mot de passe | Gestion École', loadComponent: () => import('./components/auth/accept-invitation/accept-invitation.component').then(module => module.AcceptInvitationComponent), data: { invitationType: 'registration' } },
	{
		path: '',
		loadComponent: () => import('./shared/layout/authenticated-layout.component').then(module => module.AuthenticatedLayoutComponent),
		canActivate: [authGuard],
		canActivateChild: [authGuard, permissionGuard, schoolYearOnboardingGuard],
		children: [
            { path: 'setup/school-year', title: 'Configurer l’année scolaire | Gestion École', loadComponent: () => import('./components/academic-year/school-year-onboarding/school-year-onboarding.component').then(module => module.SchoolYearOnboardingComponent), data: { permissions: ['can_academic_year_create'], globalPermissions: true } },
			{ path: 'platform/permissions', title: 'Catalogue des permissions | Gestion École', loadComponent: () => import('./components/permission/permission-list/permission-list.component').then(module => module.PermissionsComponent), data: { global: true, globalPermissions: true, permissions: ['can_permission_read'] } },
			{ path: 'platform/roles', title: 'Rôles plateforme | Gestion École', loadComponent: () => import('./components/role/role-list/role-list.component').then(module => module.RolesComponent), data: { global: true, globalPermissions: true, platformPermissions: true, permissionRule: features.platformRoles } },
			{ path: 'platform/subscriptions', title: 'Abonnements | Gestion École', loadComponent: () => import('./components/subscription/subscription-list/subscription-list.component').then(module => module.SubscriptionListComponent), data: { global: true, globalPermissions: true, platformPermissions: true, permissionRule: features.platformSubscriptions } },
			{ path: 'platform/modules', title: 'Modules des écoles | Gestion École', loadComponent: () => import('./components/school-module/school-module-list/school-module-list.component').then(module => module.SchoolModuleListComponent), data: { global: true, globalPermissions: true, platformPermissions: true, permissionRule: features.platformModules } },
			{ path: 'platform/technical-admins', title: 'Administrateurs techniques | Gestion École', loadComponent: () => import('./components/technical-admin/technical-admin-list/technical-admin-list.component').then(module => module.TechnicalAdminListComponent), data: { global: true, globalPermissions: true, platformPermissions: true, permissionRule: features.platformTechnicalAdmins } },
			{ path: 'platform/audit-log', title: 'Journal de la plateforme | Gestion École', loadComponent: () => import('./components/audit/audit-log/audit-log.component').then(module => module.AuditLogComponent), data: { global: true, globalPermissions: true, platformPermissions: true, permissionRule: features.platformAuditLog } },
            { path: 'access-denied', title: 'Accès refusé | Gestion École', loadComponent: () => import('./components/auth/access-denied/access-denied.component').then(module => module.AccessDeniedComponent) },
			{ path: 'dashboard', title: 'Tableau de bord | Gestion École', loadComponent: () => import('./components/dashboard/dashboard.component').then(module => module.DashboardComponent), data: { permissionRule: features.dashboard, globalPermissions: true } },
			{ path: 'account/password', title: 'Mot de passe | Gestion École', loadComponent: () => import('./components/auth/change-password/change-password.component').then(module => module.ChangePasswordComponent), data: { permissionRule: features.password } },
			{ path: 'account/profile', title: 'Mon profil | Gestion École', loadComponent: () => import('./components/employee/employee-detail/employee-detail.component').then(module => module.EmployeeDetailComponent), data: { self: true, permissions: ['can_employee_read_self'] } },
			{ path: 'parent/phone-access', title: 'Connexion par téléphone | Gestion École', loadComponent: () => import('./components/guardian/guardian-phone-access/guardian-phone-access.component').then(module => module.GuardianPhoneAccessComponent), data: { permissions: ['can_guardian_read_children'] } },
			{ path: 'parent/children', title: 'Mes enfants | Gestion École', loadComponent: () => import('./components/guardian/guardian-children/guardian-children.component').then(module => module.GuardianChildrenComponent), data: { permissions: ['can_guardian_read_children'] } },
			{ path: 'parent/schools', title: 'Trouver une école | Gestion École', loadComponent: () => import('./components/admission/school-search/school-search.component').then(module => module.SchoolSearchComponent), data: { permissions: ['can_guardian_admission_read'] } },
			{ path: 'parent/admissions', title: 'Mes demandes | Gestion École', loadComponent: () => import('./components/admission/parent-admission-list/parent-admission-list.component').then(module => module.ParentAdmissionListComponent), data: { permissions: ['can_guardian_admission_read'] } },
			{ path: 'parent/admissions/:requestId', title: 'Demande d’admission | Gestion École', loadComponent: () => import('./components/admission/parent-admission-detail/parent-admission-detail.component').then(module => module.ParentAdmissionDetailComponent), data: { permissions: ['can_guardian_admission_read'] } },
			{ path: 'parent/messages', title: 'Messages de l’école | Gestion École', loadComponent: () => import('./components/communication/guardian-conversations/guardian-conversations.component').then(module => module.GuardianConversationsComponent), data: { permissions: ['can_guardian_read_children'] } },
			{ path: 'announcements', title: 'Notifications | Gestion École', loadComponent: () => import('./components/communication/my-announcements/my-announcements.component').then(module => module.MyAnnouncementsComponent), data: { permissionRule: features.receivedAnnouncements } },
			{ path: 'parent/children/:studentId', title: 'Suivi de l’enfant | Gestion École', loadComponent: () => import('./components/guardian/guardian-child-detail/guardian-child-detail.component').then(module => module.GuardianChildDetailComponent), data: { permissions: ['can_guardian_read_children'] } },
			{ path: 'parent/children/:studentId/school-years/:academicYearId/learning', title: 'Cours et devoirs | Gestion École', loadComponent: () => import('./components/learning/learning-workspace/learning-workspace.component').then(module => module.LearningWorkspaceComponent), data: { permissions: ['can_guardian_read_children'] }, canDeactivate: [pendingChangesGuard] },
			{ path: 'parent/children/:studentId/school-years/:academicYearId/remote-sessions', title: 'Séances à distance | Gestion École', loadComponent: () => import('./components/remote-session/guardian-remote-sessions/guardian-remote-sessions.component').then(module => module.GuardianRemoteSessionsComponent), data: { permissions: ['can_guardian_read_children'] } },
			{ path: 'establishments', title: 'Établissements | Gestion École', loadComponent: () => import('./components/establishment/establishment-list/establishment-list.component').then(module => module.EstablishmentsComponent), data: { permissionRule: features.establishments } },
			{ path: 'establishments/:establishmentId/license-registration', title: 'Enregistrer une licence | Gestion École', loadComponent: () => import('./components/establishment/establishment-list/establishment-list.component').then(module => module.EstablishmentsComponent), data: { licenseRegistration: true, globalPermissions: true, permissionRule: { any: ['can_establishment_onboard', { all: ['can_license_assign', 'can_license_offer_read'] }] } } },
			{ path: 'establishments/:establishmentId/license', title: 'Licence | Gestion École', loadComponent: () => import('./components/license/license-workspace/license-workspace.component').then(module => module.LicenseWorkspaceComponent), data: { permissionRule: features.license, globalPermissions: true } },
			{
				path: 'establishments/:establishmentId/employees',
				redirectTo: 'establishments/:establishmentId/team/employees',
				pathMatch: 'full'
			},
			{
				path: 'establishments/:establishmentId',
				loadComponent: () => import('./components/establishment/establishment-workspace/establishment-workspace.component').then(module => module.EstablishmentWorkspaceComponent),
				children: [
					{ path: '', title: 'Configuration | Gestion École', loadComponent: () => import('./components/establishment/establishment-settings/establishment-settings.component').then(module => module.EstablishmentSettingsComponent), pathMatch: 'full', data: { permissionRule: features.settings } },
					{
						path: 'team',
						loadComponent: () => import('./components/employee/employee-workspace/employee-workspace.component').then(module => module.EmployeeWorkspaceComponent),
						children: [
							{ path: 'employees', title: 'Personnel | Gestion École', loadComponent: () => import('./components/employee/employee-list/employee-list.component').then(module => module.EmployeeListComponent), data: { permissionRule: features.employees } },
							{ path: 'employees/:employeeId', title: 'Fiche du personnel | Gestion École', loadComponent: () => import('./components/employee/employee-detail/employee-detail.component').then(module => module.EmployeeDetailComponent), data: { permissions: ['can_employee_read'] } },
							{ path: 'positions', title: 'Postes | Gestion École', loadComponent: () => import('./components/position/position-list/position-list.component').then(module => module.PositionsComponent), data: { permissionRule: features.positions } },
							{ path: 'roles', title: 'Rôles | Gestion École', loadComponent: () => import('./components/role/role-list/role-list.component').then(module => module.RolesComponent), data: { permissionRule: features.roles } },
							{ path: 'permissions', title: 'Permissions | Gestion École', loadComponent: () => import('./components/permission/permission-list/permission-list.component').then(module => module.PermissionsComponent), data: { permissions: ['can_permission_read'] } },
							{ path: '', redirectTo: 'employees', pathMatch: 'full' }
						]
					},
					{ path: 'students/:studentId/edit', title: 'Modifier un élève | Gestion École', loadComponent: () => import('./components/student/student-list/student-list.component').then(module => module.StudentListComponent), data: { permissions: ['can_student_read'] } },
                    { path: 'students', title: 'Élèves | Gestion École', loadComponent: () => import('./components/student/student-list/student-list.component').then(module => module.StudentListComponent), data: { permissionRule: features.students } },
					{ path: 'admissions', title: 'Admissions | Gestion École', loadComponent: () => import('./components/admission/admission-list/admission-list.component').then(module => module.AdmissionListComponent), data: { permissionRule: features.admissions } },
					{ path: 'campuses', title: 'Campus | Gestion École', loadComponent: () => import('./components/campus/campus-list/campus-list.component').then(module => module.CampusListComponent), data: { permissionRule: features.campuses } },
					{ path: 'audit-log', title: 'Journal d’activité | Gestion École', loadComponent: () => import('./components/audit/audit-log/audit-log.component').then(module => module.AuditLogComponent), data: { permissionRule: features.auditLog } },
					{ path: 'referentials', title: 'Matières | Gestion École', loadComponent: () => import('./components/establishment/establishment-referentials/establishment-referentials.component').then(module => module.EstablishmentReferentialsComponent), data: { permissionRule: features.subjects } },
					{ path: 'announcements', title: 'Annonces | Gestion École', loadComponent: () => import('./components/communication/announcement-list/announcement-list.component').then(module => module.AnnouncementListComponent), data: { permissionRule: features.announcements } },
					{ path: 'conversations', title: 'Messages | Gestion École', loadComponent: () => import('./components/communication/conversation-workspace/conversation-workspace.component').then(module => module.ConversationWorkspaceComponent), data: { permissionRule: features.conversations } },
					{ path: 'payment-changes', title: 'Demandes de la caisse | Gestion École', loadComponent: () => import('./components/tuition/payment-change-page/payment-change-page.component').then(module => module.PaymentChangePageComponent), data: { permissions: ['can_payment_change_read'] } },
					{ path: 'subscription', title: 'Abonnement | Gestion École', loadComponent: () => import('./components/subscription/subscription-overview/subscription-overview.component').then(module => module.SubscriptionOverviewComponent), data: { permissionRule: features.subscription } },
					{
						path: 'school-years/:academicYearId',
						loadComponent: () => import('./components/academic-year/academic-year-workspace/academic-year-workspace.component').then(module => module.AcademicYearWorkspaceComponent),
                data: { permissions: ['can_academic_year_read'] },
						children: [
							{ path: 'learning', title: 'Cours et devoirs | Gestion École', loadComponent: () => import('./components/learning/learning-workspace/learning-workspace.component').then(module => module.LearningWorkspaceComponent), data: { permissionRule: features.learning }, canDeactivate: [pendingChangesGuard], runGuardsAndResolvers: 'always' },
							{ path: 'remote-sessions', title: 'Séances à distance | Gestion École', loadComponent: () => import('./components/remote-session/remote-session-list/remote-session-list.component').then(module => module.RemoteSessionListComponent), data: { permissionRule: features.remoteSessions } },
							{ path: 'timetable', title: 'Emploi du temps | Gestion École', loadComponent: () => import('./components/timetable/timetable-workspace/timetable-workspace.component').then(module => module.TimetableWorkspaceComponent), data: { permissionRule: features.timetable }, canDeactivate: [pendingChangesGuard], runGuardsAndResolvers: 'always' },
														{ path: 'classes', title: 'Classes | Gestion École', loadComponent: () => import('./components/academic-year/academic-year-classes/academic-year-classes.component').then(module => module.AcademicYearClassesComponent), data: { permissionRule: features.classes } },
														{ path: 'attendance', title: 'Présences | Gestion École', loadComponent: () => import('./components/attendance/attendance-sheet/attendance-sheet.component').then(module => module.AttendanceSheetComponent), data: { permissionRule: features.attendance, offline: 'can_attendance_write' }, canDeactivate: [pendingChangesGuard], runGuardsAndResolvers: 'always' },
														{ path: 'attendance/justifications', title: 'Justifications d’absence | Gestion École', loadComponent: () => import('./components/attendance/absence-justification-review/absence-justification-review.component').then(module => module.AbsenceJustificationReviewComponent), data: { permissions: ['can_attendance_write'] } },
														{ path: 'attendance/history/:studentId', title: 'Historique des présences | Gestion École', loadComponent: () => import('./components/attendance/attendance-history/attendance-history.component').then(module => module.AttendanceHistoryComponent), data: { permissions: ['can_attendance_read'] } },
							{ path: 'grades', title: 'Notes et bulletins | Gestion École', loadComponent: () => import('./components/grade/grade-workspace/grade-workspace.component').then(module => module.GradeWorkspaceComponent), data: { permissionRule: features.grades, offline: 'can_grade_write' }, canDeactivate: [pendingChangesGuard], runGuardsAndResolvers: 'always' },
							{ path: 'exams', title: 'Examens officiels | Gestion École', loadComponent: () => import('./components/exam/exam-workspace/exam-workspace.component').then(module => module.ExamWorkspaceComponent), data: { permissionRule: features.exams } },
							{ path: 'enrollments', title: 'Inscriptions | Gestion École', loadComponent: () => import('./components/enrollment/enrollment-workspace/enrollment-workspace.component').then(module => module.EnrollmentWorkspaceComponent), data: { permissionRule: features.enrollments }, canDeactivate: [pendingChangesGuard], runGuardsAndResolvers: 'always' },
							{ path: 'calendar', title: 'Calendrier scolaire | Gestion École', loadComponent: () => import('./components/academic-year/academic-year-calendar/academic-year-calendar.component').then(module => module.AcademicYearCalendarComponent), data: { permissionRule: features.calendar } },
							{ path: 'finance', title: 'Finances | Gestion École', loadComponent: () => import('./components/academic-year/academic-year-finance/academic-year-finance.component').then(module => module.AcademicYearFinanceComponent), data: { permissionRule: features.finance }, canDeactivate: [pendingChangesGuard] },
							{ path: 'reports', title: 'Rapports élèves | Gestion École', loadComponent: () => import('./components/academic-year/academic-year-reports/academic-year-reports.component').then(module => module.AcademicYearReportsComponent), data: { permissionRule: features.studentReports } },
							{ path: 'student-imports', title: 'Importer des élèves | Gestion École', loadComponent: () => import('./components/academic-year/academic-year-student-import/academic-year-student-import.component').then(module => module.AcademicYearStudentImportComponent), data: { permissionRule: features.studentImport } },
							{ path: '', redirectTo: 'classes', pathMatch: 'full' }
						]
					}
				]
			},
			{ path: '', redirectTo: 'establishments', pathMatch: 'full' }
		]
	},
	{ path: '**', redirectTo: 'establishments' }
];
