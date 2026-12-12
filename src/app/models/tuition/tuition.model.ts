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
  description?: string;
}

export interface FeeCreationResponse {
  fee: TuitionFee;
  chargesCreated: number;
}

export interface ApplyTuitionFeeResponse {
  chargesCreated: number;
}

export interface TuitionPayment {
  description?: string | null;
  id: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  paymentMethodCode: string;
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
  payments: TuitionPayment[];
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
  reference: string | null;
  receivedAt: string;
  recordedBy: string;
  chargeAmount: number;
  balanceAfterPayment: number;
  dueDate: string;
}
