import type { PaymentEligibility } from '../tuition/payment-order.model';
import type { TuitionFee, TuitionPayment } from '../tuition/tuition.model';

export type PaymentMode = 'FULL' | 'INSTALLMENTS' | 'DEFERRED' | 'PERIODIC';
export type PaymentAnchor = 'FIXED' | 'ENROLLMENT' | 'SCHOOL_START' | 'CONFIRMATION' | 'FIRST_INSTALLMENT' | 'PREVIOUS_INSTALLMENT' | 'DEPOSIT_PAYMENT';
export type InstallmentStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED' | 'WAIVED';
export interface PlanValue { readonly amount?: number | null; readonly percentage?: number | null; readonly basis?: 'TOTAL' | 'BALANCE_AFTER_DEPOSIT' | null }
export interface PlanDate { readonly anchor: PaymentAnchor; readonly date?: string | null; readonly offsetDays?: number | null }
export interface PlanItem { readonly label: string; readonly value?: PlanValue | null; readonly due: PlanDate; readonly requiredAtEnrollment?: boolean; readonly graceDays?: number }
/** Traitement d'un versement inférieur à la tranche attendue. */
export type PartialPaymentPolicy = 'ALLOWED' | 'DEROGATION_REQUIRED' | 'REFUSED';
export interface DiscountOffer { readonly label: string; readonly value: PlanValue; readonly validUntil?: string | null; readonly derogationRequired?: boolean }
export interface PaymentPlanTerms {
  readonly partialPaymentPolicy?: PartialPaymentPolicy;
  readonly discountOffer?: DiscountOffer | null;
  readonly mode: PaymentMode;
  readonly chargeMode: 'ANNUAL' | 'RECURRING';
  readonly deposit?: PlanValue | null;
  readonly depositDate?: PlanDate | null;
  readonly depositRequired?: boolean;
  readonly minimumAtEnrollment?: PlanValue | null;
  readonly maximumDeferred?: number | null;
  readonly deferralApprovalRequired?: boolean;
  readonly fullPaymentBeforeConfirmation?: boolean;
  readonly installments?: readonly PlanItem[];
  readonly periodicity?: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'CUSTOM' | null;
  readonly startsOn?: string | null;
  readonly endsOn?: string | null;
  readonly installmentCount?: number | null;
  readonly paymentDay?: number | null;
  readonly graceDays?: number;
}
export interface CreatePaymentPlan {
  readonly feeTypeId: string;
  readonly feeId?: string | null;
  readonly academicYearId?: string | null;
  readonly schoolClassId?: string | null;
  readonly schoolClassIds?: readonly string[];
  readonly studentIds?: readonly string[];
  readonly enrollmentType?: 'NEW' | 'RENEWAL' | null;
  readonly name: string;
  readonly defaultPlan?: boolean;
  readonly replacesPlanId?: string | null;
  readonly terms: PaymentPlanTerms;
}
export interface PaymentPlan extends CreatePaymentPlan {
  readonly id: string; readonly establishmentId: string; readonly version: number; readonly enabled: boolean;
  readonly createdAt: string; readonly createdBy: string;
}
export interface EnrollmentFinancialSelection {
  readonly feeId: string; readonly paymentPlanId?: string | null; readonly discountAmount?: number;
  readonly approveDeferral?: boolean; readonly overrideMinimum?: boolean; readonly reason?: string; readonly applyProposedDiscount?: boolean;
}
export interface CalculatedInstallment {
  readonly order: number; readonly label: string; readonly amount: number; readonly dueOn: string | null;
  readonly graceEndsOn: string | null; readonly requiredAtEnrollment: boolean; readonly deposit: boolean;
}
export interface ScheduleCalculation {
  readonly gross: number; readonly discount: number; readonly net: number; readonly requiredAtEnrollment: number;
  readonly installments: readonly CalculatedInstallment[];
}
export interface FeeFinancePreview {
  readonly fee: TuitionFee; readonly allowedPlans: readonly PaymentPlan[]; readonly selectedPlanId: string | null;
  readonly calculation: ScheduleCalculation | null; readonly approvalRequired: boolean; readonly selectionRequired: boolean; readonly locked?: boolean;
}
export interface EnrollmentFinancePreview { readonly studentId: string | null; readonly academicYearId: string; readonly fees: readonly FeeFinancePreview[] }
export interface StudentPaymentInstallment {
  readonly id: string; readonly chargeId: string; readonly establishmentId: string; readonly studentId: string;
  readonly currency: string; readonly feeName: string; readonly studentName: string; readonly order: number; readonly label: string; readonly originalAmount: number; readonly amount: number;
  readonly paid: number; readonly dueOn: string | null; readonly graceEndsOn: string | null;
  readonly requiredAtEnrollment: boolean; readonly deposit: boolean; readonly lifecycle: string;
  readonly deferred: boolean; readonly settledAt: string | null;
}
export interface InstallmentView {
  readonly installment: StudentPaymentInstallment; readonly remaining: number; readonly status: InstallmentStatus; readonly overdue: boolean;
}
export interface ScheduleDetails {
  readonly chargeId: string; readonly establishmentId: string; readonly studentId: string; readonly academicYearId: string;
  readonly enrollmentId: string | null; readonly planId: string | null; readonly legacy: boolean;
  readonly grossAmount: number; readonly discountAmount: number; readonly minimumAtEnrollment: number;
  readonly terms: PaymentPlanTerms | null; readonly lifecycle: string;
}
export interface StudentPaymentSchedule {
  readonly paymentEligibility?: PaymentEligibility;
  readonly schedule: ScheduleDetails; readonly name: string; readonly currency: string; readonly netAmount: number; readonly paid: number; readonly remaining: number;
  readonly currentlyDue: number; readonly futureAmount: number; readonly installments: readonly InstallmentView[];
}
export interface CurrencyFinanceTotals {
  readonly currency: string; readonly gross: number; readonly discount: number; readonly net: number; readonly paid: number;
  readonly remaining: number; readonly currentlyDue: number; readonly futureAmount: number; readonly credit: number;
}
export interface PaymentReversal {
  readonly id: string; readonly paymentId: string; readonly chargeId: string; readonly amount: number;
  readonly kind: 'REFUND' | 'VOID'; readonly reason: string; readonly createdBy: string; readonly createdAt: string;
}
export interface FinancialCredit {
  readonly id: string; readonly amount: number; readonly currency: string; readonly kind: 'DEPOSIT' | 'APPLY' | 'REFUND';
  readonly receiptNumber: string; readonly reason: string; readonly createdBy: string; readonly createdAt: string;
}
export interface StudentFinancialSummary {
  readonly studentId: string; readonly academicYearId: string; readonly schedules: readonly StudentPaymentSchedule[];
  readonly totals: readonly CurrencyFinanceTotals[]; readonly payments: readonly TuitionPayment[];
  readonly reversals: readonly PaymentReversal[]; readonly credits: readonly FinancialCredit[];
}
export interface PaymentBatch {
  readonly derogationReason?: string;
  readonly description?: string;
  readonly amount: number; readonly currency: string; readonly paymentMethodCode?: string; readonly reference?: string;
  readonly acceptOverpayment?: boolean; readonly useCredit?: boolean;
  readonly allocations?: readonly { readonly installmentId: string; readonly amount: number }[];
}
export interface PaymentBatchResult {
  readonly id: string; readonly receiptNumber: string; readonly receivedAmount: number; readonly appliedAmount: number;
  readonly creditedAmount: number; readonly currency: string; readonly fromCredit: boolean; readonly payments: readonly TuitionPayment[];
}
export interface ScheduleAdjustment {
  readonly kind: 'DEFER' | 'RESCHEDULE' | 'DISCOUNT' | 'WAIVE' | 'CANCEL'; readonly reason: string;
  readonly installmentId?: string; readonly dueOn?: string; readonly graceDays?: number; readonly discountAmount?: number;
  readonly installments?: readonly { readonly label: string; readonly amount: number; readonly dueOn: string; readonly graceDays: number }[];
}
export interface FinancialEvent {
  readonly id: string; readonly kind: string; readonly reason: string; readonly createdBy: string; readonly createdAt: string;
  readonly beforeJson: string; readonly afterJson: string;
}
export interface InstallmentFilter {
  readonly studentId?: string; readonly schoolClassId?: string; readonly feeTypeId?: string; readonly from?: string; readonly to?: string;
  readonly status?: InstallmentStatus | 'OVERDUE'; readonly overdueOnly?: boolean; readonly page?: number; readonly size?: number;
}
export interface ReminderSettings { readonly establishmentId?: string; readonly enabled: boolean; readonly daysBefore: number; readonly repeatDays: number; readonly zoneId: string }
export interface PaymentNotification { readonly id: string; readonly studentId: string; readonly studentName?: string | null; readonly kind: 'DUE_SOON' | 'OVERDUE'; readonly message: string; readonly createdAt: string }
export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = { FULL: 'Paiement intégral', INSTALLMENTS: 'Paiement en tranches', DEFERRED: 'Paiement différé', PERIODIC: 'Paiement périodique' };
/** Décisions tracées sur un échéancier. */
export const FINANCIAL_EVENT_LABELS: Readonly<Record<string, string | undefined>> = {
  INITIALIZED: 'Échéancier créé', REOPENED: 'Échéancier rouvert par une nouvelle inscription', PLAN_CHANGED: 'Modèle de paiement choisi à l’encaissement', DEFER: 'Échéance reportée', RESCHEDULE: 'Solde rééchelonné',
  DISCOUNT: 'Réduction accordée', WAIVE: 'Solde exonéré', CANCEL: 'Solde annulé', PARTIAL_PAYMENT_DEROGATION: 'Versement partiel accepté par dérogation', INSTALLMENT_ORDER_DEROGATION: 'Tranche réglée avant une précédente, par dérogation',
  REFUND: 'Paiement remboursé', VOID: 'Paiement annulé'
};
export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = { PENDING: 'En attente', PARTIALLY_PAID: 'Partiellement réglée', PAID: 'Réglée', CANCELLED: 'Annulée', WAIVED: 'Exonérée' };
