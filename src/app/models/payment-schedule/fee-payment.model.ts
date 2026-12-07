import type { PaymentMode, PaymentPlanTerms } from './payment-schedule.model';

export interface FeePaymentItem {
  readonly id: number;
  readonly label: string;
  readonly value: number | null;
  readonly percentage: boolean;
  readonly dueDate: string;
  readonly requiredAtEnrollment: boolean;
}

export interface FeePaymentDraft {
  readonly mode: PaymentMode;
  readonly dueDate: string;
  readonly graceDays: number | null;
  readonly deposit: number | null;
  readonly depositPercentage: boolean;
  readonly depositRequired: boolean;
  readonly minimum: number | null;
  readonly items: readonly FeePaymentItem[];
  readonly periodicity: NonNullable<PaymentPlanTerms['periodicity']>;
  readonly startsOn: string;
  readonly endsOn: string;
  readonly installmentCount: number | null;
  readonly paymentDay: number | null;
  readonly recurring: boolean;
}

export interface FeePaymentPreview {
  readonly error: string | null;
  readonly terms: PaymentPlanTerms | null;
  readonly dueDate: string;
  readonly total: number;
  readonly minimum: number;
  readonly installments: readonly {
    readonly label: string;
    readonly amount: number;
    readonly dueDate: string | null;
    readonly requiredAtEnrollment: boolean;
  }[];
}
