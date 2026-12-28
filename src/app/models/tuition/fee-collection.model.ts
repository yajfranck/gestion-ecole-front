import type { PartialPaymentPolicy } from '../payment-schedule/payment-schedule.model';
import type { PaymentEligibility } from './payment-order.model';
import type { TuitionPayment } from './tuition.model';

export type CollectionStep = 'IDENTIFY_STUDENT' | 'ENROLL_STUDENT' | 'COLLECT';
export interface CollectionInstallment { readonly order: number; readonly label: string; readonly amount: number; readonly dueOn: string | null; readonly graceEndsOn: string | null }
export interface DiscountProposal { readonly label: string; readonly amount: number; readonly validUntil: string | null; readonly derogationRequired: boolean }
/** Les montants sont absents tant qu'un modèle doit être choisi (`selectionRequired`). */
export interface CollectionOption {
  readonly feeId: string; readonly chargeId: string | null; readonly name: string; readonly description: string | null; readonly currency: string;
  readonly allowedPlans: readonly { readonly id: string; readonly name: string; readonly defaultPlan: boolean }[];
  readonly selectedPlanId: string | null; readonly selectionRequired: boolean;
  readonly gross: number | null; readonly discount: number | null; readonly net: number | null; readonly paid: number;
  readonly balance: number | null; readonly expectedAmount: number | null;
  readonly partialPaymentPolicy: PartialPaymentPolicy; readonly discountProposal: DiscountProposal | null;
  readonly installments: readonly CollectionInstallment[]; readonly paymentEligibility: PaymentEligibility | null;
}
export interface FeeCollectionForm {
  readonly feeTypeId: string; readonly feeTypeCode: string; readonly feeTypeName: string; readonly nextStep: CollectionStep;
  readonly studentCreationAllowed: boolean; readonly descriptionRequired: boolean; readonly customFeeAllowed: boolean;
  readonly studentId: string | null; readonly enrollmentId: string | null; readonly schoolClassId: string | null;
  readonly options: readonly CollectionOption[];
}
export interface CollectFeeRequest {
  readonly studentId: string; readonly feeTypeId: string; readonly feeId?: string;
  readonly otherFee?: { readonly description: string; readonly amount: number; readonly currency: string };
  readonly schoolClassId?: string; readonly paymentPlanId?: string;
  readonly amount: number; readonly paymentMethodCode: string; readonly reference?: string; readonly description?: string;
  readonly applyProposedDiscount?: boolean; readonly derogationReason?: string;
  /** Rangs des tranches réglées, seulement si une tranche antérieure reste impayée. */
  readonly installmentOrders?: readonly number[];
}
export interface FeeCollectionResult {
  readonly feeId: string; readonly chargeId: string; readonly discount: number; readonly net: number;
  readonly totalPaid: number; readonly balance: number; readonly payment: TuitionPayment;
}
