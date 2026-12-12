import type { PaymentPlanTerms } from './payment-schedule.model';

/** Point de départ des délais. `FEE` reprend la date limite du frais (règlement en une fois seulement). */
export type PaymentModelDue = 'FEE' | 'ENROLLMENT' | 'SCHOOL_START' | 'FIXED';
export interface PaymentModelRow { label: string; value: number | null; days: number | null; date: string; requiredAtEnrollment: boolean }

/** Saisie du formulaire « Modèle de paiement ». */
export interface PaymentModelDraft {
  name: string;
  feeTypeId: string;
  feeId: string | null;
  academicYearId: string | null;
  enrollmentType: 'NEW' | 'RENEWAL' | null;
  schoolClassIds: string[];
  studentIds: string[];
  defaultPlan: boolean;
  /** Règles non modifiables dans ce formulaire (périodique, acompte…) : conservées telles quelles. */
  keptTerms: PaymentPlanTerms | null;
  inInstallments: boolean;
  unit: 'percentage' | 'amount';
  due: PaymentModelDue;
  rows: PaymentModelRow[];
  graceDays: number | null;
  acceptPartial: boolean;
  partialDerogation: boolean;
  discount: boolean;
  discountLabel: string;
  discountUnit: 'percentage' | 'amount';
  discountValue: number | null;
  discountUntil: string;
  discountDerogation: boolean;
}
