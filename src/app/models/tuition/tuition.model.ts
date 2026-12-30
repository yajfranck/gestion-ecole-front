import type { Page } from '../page/page.model';
import type { PaymentEligibility } from './payment-order.model';
import type { PaymentPlanTerms } from '../payment-schedule/payment-schedule.model';

export interface TuitionPaymentMethod {
  id: string;
  establishmentId: string;
  code: string;
  name: string;
}

export interface RenamePaymentMethodRequest {
  name: string;
}

export interface TuitionFeeType {
  system?: boolean;
  paymentPriority?: number;
  paymentBlocking?: boolean;
  /** À solder avant la délivrance du certificat de scolarité. */
  certificateRequired?: boolean;
  id: string;
  establishmentId: string;
  code: string;
  name: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTuitionFeeTypeRequest {
  code: string;
  name: string;
}

export interface RenameTuitionFeeTypeRequest {
  name: string;
}

export interface PaymentMethodInput {
  code: string;
  name: string;
}

export type TuitionFeeScope = 'ACADEMIC_YEAR' | 'SCHOOL_CLASS' | 'STUDENT';

export interface TuitionFee {
  id: string;
  establishmentId: string;
  academicYearId: string;
  name: string;
  feeTypeId: string;
  feeTypeCode: string;
  feeTypeName: string;
  amount: number;
  currency: string;
  dueDate: string;
  scope: TuitionFeeScope;
  schoolClassId: string | null;
  schoolClassIds: string[];
  studentId: string | null;
  createdAt: string;
  description?: string | null;
  /** Au moins un élève doit ce frais ; fourni par la liste des frais. */
  billed?: boolean;
}

export interface UpdateTuitionFeeRequest {
  name: string;
  feeTypeId: string;
  description: string | null;
  amount: number;
  currency: string;
  dueDate: string;
  /** Liste complète voulue ; vide pour un frais annuel ou individuel. */
  schoolClassIds: string[];
  studentId: string | null;
  /** Remplace le règlement propre au frais ; absent, il est conservé. */
  paymentTerms?: PaymentPlanTerms;
  /** Retire le règlement propre au frais, qui suit alors le modèle de son type. */
  removePaymentTerms?: boolean;
  /** Approuve un report de paiement ; exige `can_payment_schedule_override`. */
  deferralApprovalReason?: string;
}

export interface CreateTuitionFeeRequest {
  name: string;
  feeTypeId: string;
  amount: number;
  currency: string;
  dueDate: string;
  schoolClassId?: string | null;
  schoolClassIds?: string[] | null;
  studentId?: string | null;
  paymentTerms?: PaymentPlanTerms;
  /** Approuve le report prévu par le modèle ; exige `can_payment_schedule_override`. */
  deferralApprovalReason?: string;
  description?: string;
}

export interface FeeCreationResponse {
  fee: TuitionFee;
  chargesCreated: number;
}

export interface TuitionPayment {
  description?: string | null;
  id: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  paymentMethodCode: string;
  /** Libellé au moment du paiement, conservé même si le moyen est renommé ou désactivé. */
  paymentMethodName?: string;
  /** Part annulée ou remboursée depuis ; 0 sinon. */
  reversedAmount?: number;
  reference: string | null;
  receivedAt: string;
  recordedBy: string;
}

export interface StudentFeeCharge {
  paymentEligibility?: PaymentEligibility;
  id: string;
  feeId: string;
  establishmentId: string;
  academicYearId: string;
  studentId: string;
  studentNumber: string;
  studentFirstName: string;
  studentLastName: string;
  name: string;
  amount: number;
  currency: string;
  dueDate: string;
  totalPaid: number;
  balance: number;
  overdue: boolean;
  /** Part des échéances dont le délai de grâce est dépassé. */
  overdueBalance?: number;
  /** Plus proche échéance non soldée, à défaut la date du frais. */
  nextDueDate?: string | null;
  /** Solde fermé par l’annulation de l’inscription, et non réglé. */
  closedByCancellation?: boolean;
  payments: TuitionPayment[];
}

/** Un paiement de l'année, avec l'élève et le frais concernés. */
export interface PaymentHistoryEntry {
  id: string;
  receiptNumber: string;
  studentId: string;
  studentNumber: string;
  studentFirstName: string;
  studentLastName: string;
  schoolClassId: string | null;
  schoolClassName: string | null;
  chargeId: string;
  feeId: string;
  feeName: string;
  feeTypeName: string;
  amount: number;
  reversedAmount: number;
  currency: string;
  paymentMethodCode: string;
  paymentMethodName: string;
  reference: string | null;
  receivedAt: string;
  recordedBy: string;
  description: string | null;
}

/** Totaux de tout le résultat filtré, pas seulement de la page affichée. */
export interface PaymentHistoryTotal {
  currency: string;
  received: number;
  reversed: number;
}

export interface PaymentHistoryPage extends Page<PaymentHistoryEntry> {
  totals: PaymentHistoryTotal[];
}

export interface PaymentHistoryQuery {
  search?: string;
  schoolClassId?: string;
  feeTypeId?: string;
  /** Jours inclus, au format AAAA-MM-JJ. */
  from?: string;
  to?: string;
}

/** Totaux de tout le résultat filtré, pas seulement de la page affichée. */
export interface OutstandingTotal {
  currency: string;
  balance: number;
  overdueBalance: number;
}

export interface OutstandingChargesPage extends Page<StudentFeeCharge> {
  totals: OutstandingTotal[];
}

/** Échéance dépassée après le délai de grâce, ou non ; sans valeur, toutes les créances. */
export type OutstandingDueStatus = 'OVERDUE' | 'NOT_OVERDUE';

export interface OutstandingChargesQuery {
  page?: number;
  size?: number;
  search?: string;
  dueStatus?: OutstandingDueStatus | '';
  schoolClassId?: string;
  feeTypeId?: string;
}

/** Code du type de frais système regroupant les achats divers (tenues, APE…). */
export const OTHER_FEE_TYPE_CODE = 'AUTRES';

export interface RecordTuitionPaymentRequest {
  derogationReason?: string;
  description?: string | null;
  amount: number;
  paymentMethodCode: string;
  reference?: string;
}

export interface PaymentReceipt {
  description?: string | null;
  receiptNumber: string;
  paymentId: string;
  establishmentId: string;
  studentId: string;
  studentNumber: string;
  studentFirstName: string;
  studentLastName: string;
  feeName: string;
  amountPaid: number;
  currency: string;
  paymentMethodCode: string;
  paymentMethodName?: string;
  reversedAmount?: number;
  reference: string | null;
  receivedAt: string;
  recordedBy: string;
  chargeAmount: number;
  balanceAfterPayment: number;
  dueDate: string;
}
