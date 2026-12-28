import type { PaymentModelDraft, PaymentModelDue, PaymentModelRow } from '../models/payment-schedule/payment-model-draft.model';
import type { CreatePaymentPlan, PartialPaymentPolicy, PaymentPlan, PaymentPlanTerms, PlanDate, PlanItem, PlanValue } from '../models/payment-schedule/payment-schedule.model';

export const PARTIAL_PAYMENT_LABELS: Record<PartialPaymentPolicy, string> = {
  ALLOWED: 'Versement partiel accepté', DEROGATION_REQUIRED: 'Versement partiel sur dérogation', REFUSED: 'Versement partiel refusé'
};
export const MAX_INSTALLMENTS = 24;
const MAX_NAME_LENGTH = 120;
const MAX_TARGET_CLASSES = 200;
const MAX_TARGET_STUDENTS = 500;

/** Pourcentages égaux à quatre décimales ; la dernière tranche complète exactement 100 %. */
export function equalPercentages(count: number): number[] {
  const each = Math.floor(1000000 / count);
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? 1000000 - each * index : each) / 10000);
}

export function installmentRows(count: number, unit: PaymentModelDraft['unit'], previous: readonly PaymentModelRow[] = []): PaymentModelRow[] {
  const shares = equalPercentages(count);
  return Array.from({ length: count }, (_, index) => ({
    label: previous[index]?.label || `Tranche ${index + 1}`,
    value: unit === 'percentage' ? shares[index] : previous[index]?.value ?? null,
    days: previous[index]?.days ?? index * 30,
    date: previous[index]?.date ?? '',
    requiredAtEnrollment: previous[index]?.requiredAtEnrollment ?? index === 0
  }));
}

export function newPaymentModel(): PaymentModelDraft {
  return {
    name: '', feeTypeId: '', feeId: null, academicYearId: null, enrollmentType: null, schoolClassIds: [], studentIds: [], defaultPlan: true,
    keptTerms: null, inInstallments: false, unit: 'percentage', due: 'FEE',
    rows: [{ label: 'Solde', value: 100, days: 0, date: '', requiredAtEnrollment: true }], graceDays: 0,
    acceptPartial: true, partialDerogation: false,
    discount: false, discountLabel: '', discountUnit: 'percentage', discountValue: null, discountUntil: '', discountDerogation: false
  };
}

/** Reprend un modèle existant ; ses règles non prises en charge ici restent intactes dans `keptTerms`. */
export function editPaymentModel(plan: PaymentPlan): PaymentModelDraft {
  const terms = plan.terms;
  const policy = terms.partialPaymentPolicy ?? 'ALLOWED';
  const offer = terms.discountOffer;
  const base: PaymentModelDraft = {
    ...newPaymentModel(), name: plan.name, feeTypeId: plan.feeTypeId, feeId: plan.feeId ?? null, academicYearId: plan.academicYearId ?? null,
    enrollmentType: plan.enrollmentType ?? null, schoolClassIds: [...(plan.schoolClassIds ?? (plan.schoolClassId ? [plan.schoolClassId] : []))],
    studentIds: [...(plan.studentIds ?? [])], defaultPlan: !!plan.defaultPlan,
    acceptPartial: policy !== 'REFUSED', partialDerogation: policy === 'DEROGATION_REQUIRED',
    ...(offer ? {
      discount: true, discountLabel: offer.label, discountUnit: offer.value.percentage != null ? 'percentage' as const : 'amount' as const,
      discountValue: offer.value.percentage ?? offer.value.amount ?? null, discountUntil: offer.validUntil ?? '', discountDerogation: !!offer.derogationRequired
    } : {})
  };
  const simple = simpleRules(terms);
  return simple ? { ...base, ...simple } : { ...base, keptTerms: terms };
}

/**
 * Reprend un modèle comme point de départ d'un nouveau. La copie n'est pas « par défaut » : l'original l'est peut-être déjà pour la même portée.
 * Le frais, les classes et les dates fixes d'une autre année ne sont pas repris, car ils n'existent que dans celle-ci.
 */
export function duplicatePaymentModel(plan: PaymentPlan, academicYearId: string): PaymentModelDraft {
  const draft: PaymentModelDraft = { ...editPaymentModel(plan), name: `Copie de ${plan.name}`.slice(0, MAX_NAME_LENGTH).trim(), defaultPlan: false };
  if (!draft.academicYearId || draft.academicYearId === academicYearId) return draft;
  return { ...draft, academicYearId, feeId: null, schoolClassIds: [], rows: draft.rows.map(row => ({ ...row, date: '' })) };
}

function positive(value: PlanValue | null | undefined): boolean { return Number(value?.amount ?? 0) > 0 || Number(value?.percentage ?? 0) > 0; }

function simpleRules(terms: PaymentPlanTerms): Pick<PaymentModelDraft, 'inInstallments' | 'unit' | 'due' | 'rows' | 'graceDays'> | null {
  const items = terms.installments ?? [];
  if ((terms.mode !== 'FULL' && terms.mode !== 'INSTALLMENTS') || terms.chargeMode !== 'ANNUAL' || positive(terms.deposit) || positive(terms.minimumAtEnrollment)
    || terms.maximumDeferred != null || terms.deferralApprovalRequired) return null;
  if (terms.mode === 'FULL') {
    const due = items[0]?.due;
    if (due && !supportedDue(due)) return null;
    return {
      inInstallments: false, unit: 'percentage', due: (due?.anchor as PaymentModelDue | undefined) ?? 'FEE', graceDays: terms.graceDays ?? 0,
      rows: [{ label: 'Solde', value: 100, days: due?.offsetDays ?? 0, date: due?.date ?? '', requiredAtEnrollment: terms.fullPaymentBeforeConfirmation !== false }]
    };
  }
  const anchor = items[0]?.due.anchor;
  const percentages = items.every(item => item.value?.percentage != null), amounts = items.every(item => item.value?.amount != null);
  const grace = items[0]?.graceDays ?? 0;
  if (!items.length || items.length > MAX_INSTALLMENTS || terms.fullPaymentBeforeConfirmation || (!percentages && !amounts)
    || items.some(item => !supportedDue(item.due) || item.due.anchor !== anchor || (item.graceDays ?? 0) !== grace)) return null;
  return {
    inInstallments: true, unit: percentages ? 'percentage' : 'amount', due: anchor as PaymentModelDue, graceDays: grace,
    rows: items.map(item => ({
      label: item.label, value: (percentages ? item.value?.percentage : item.value?.amount) ?? null, days: item.due.offsetDays ?? 0, date: item.due.date ?? '',
      requiredAtEnrollment: !!item.requiredAtEnrollment
    }))
  };
}

function supportedDue(due: PlanDate): boolean { return due.anchor === 'FIXED' || due.anchor === 'ENROLLMENT' || due.anchor === 'SCHOOL_START'; }

function decimals(value: number | null, scale: number): value is number {
  return value !== null && Number.isFinite(value) && Math.abs(value * scale - Math.round(value * scale)) < 0.0001;
}

/** Premier problème de saisie, ou `null` si le modèle peut être envoyé. */
export function paymentModelError(draft: PaymentModelDraft): string | null {
  if (!draft.name.trim() || draft.name.trim().length > MAX_NAME_LENGTH) return 'Donnez au modèle un nom de 120 caractères maximum.';
  if (!draft.feeTypeId) return 'Choisissez le type de frais concerné.';
  if (draft.schoolClassIds.length > MAX_TARGET_CLASSES) return `Un modèle cible ${MAX_TARGET_CLASSES} classes au plus.`;
  if (draft.studentIds.length > MAX_TARGET_STUDENTS) return `Un modèle cible ${MAX_TARGET_STUDENTS} élèves au plus.`;
  if (!draft.keptTerms) {
    if (draft.graceDays === null || !Number.isInteger(draft.graceDays) || draft.graceDays < 0 || draft.graceDays > 365) return 'Le délai de grâce est un nombre entier entre 0 et 365 jours.';
    if (draft.inInstallments && (draft.rows.length < 2 || draft.rows.length > MAX_INSTALLMENTS)) return `Définissez de 2 à ${MAX_INSTALLMENTS} tranches.`;
    for (const row of draft.rows) {
      if (draft.inInstallments && (!row.label.trim() || row.label.trim().length > 120)) return 'Chaque tranche exige un libellé de 120 caractères maximum.';
      if (draft.due === 'FIXED' && !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return 'Renseignez la date de chaque échéance.';
      if ((draft.due === 'ENROLLMENT' || draft.due === 'SCHOOL_START') && (row.days === null || !Number.isInteger(row.days) || row.days < 0 || row.days > 366)) return 'Le délai est un nombre entier entre 0 et 366 jours.';
      if (draft.inInstallments && (!decimals(row.value, draft.unit === 'percentage' ? 10000 : 100) || row.value <= 0)) return 'Chaque tranche exige une valeur positive (2 décimales pour un montant, 4 pour un pourcentage).';
    }
    if (draft.inInstallments) {
      const order = draft.rows.map(row => draft.due === 'FIXED' ? row.date : row.days!);
      if (order.some((value, index) => index > 0 && value < order[index - 1])) return 'Les échéances doivent se suivre dans l’ordre chronologique.';
      if (draft.unit === 'percentage' && draft.rows.reduce((sum, row) => sum + Math.round(row.value! * 10000), 0) !== 1000000) return 'La somme des tranches doit être exactement de 100 %.';
    }
  }
  if (draft.discount) {
    if (!draft.discountLabel.trim() || draft.discountLabel.trim().length > 120) return 'Nommez la remise en 120 caractères maximum.';
    const percentage = draft.discountUnit === 'percentage';
    if (!decimals(draft.discountValue, percentage ? 10000 : 100) || draft.discountValue <= 0 || (percentage && draft.discountValue > 100)) return percentage
      ? 'La remise est un pourcentage supérieur à 0 et de 100 au plus.' : 'La remise est un montant positif avec deux décimales au plus.';
  }
  return null;
}

export function paymentModelRequest(draft: PaymentModelDraft, replacesPlanId: string | null): CreatePaymentPlan {
  const due = (row: PaymentModelRow): PlanDate => draft.due === 'FIXED'
    ? { anchor: 'FIXED', date: row.date } : { anchor: draft.due as 'ENROLLMENT' | 'SCHOOL_START', offsetDays: row.days };
  let rules: PaymentPlanTerms;
  if (draft.keptTerms) rules = draft.keptTerms;
  else if (draft.inInstallments) {
    rules = {
      mode: 'INSTALLMENTS', chargeMode: 'ANNUAL', fullPaymentBeforeConfirmation: false, graceDays: draft.graceDays!,
      installments: draft.rows.map((row): PlanItem => ({
        label: row.label.trim(), value: draft.unit === 'percentage' ? { percentage: row.value, basis: 'TOTAL' } : { amount: row.value },
        due: due(row), requiredAtEnrollment: row.requiredAtEnrollment, graceDays: draft.graceDays!
      }))
    };
  } else {
    rules = {
      mode: 'FULL', chargeMode: 'ANNUAL', fullPaymentBeforeConfirmation: draft.rows[0].requiredAtEnrollment, graceDays: draft.graceDays!,
      installments: draft.due === 'FEE' ? [] : [{ label: 'Solde', due: due(draft.rows[0]), graceDays: draft.graceDays! }]
    };
  }
  return {
    feeTypeId: draft.feeTypeId, feeId: draft.feeId, academicYearId: draft.academicYearId, enrollmentType: draft.enrollmentType,
    schoolClassIds: [...draft.schoolClassIds], studentIds: [...draft.studentIds], name: draft.name.trim(), defaultPlan: draft.defaultPlan, replacesPlanId,
    terms: {
      ...rules,
      partialPaymentPolicy: !draft.acceptPartial ? 'REFUSED' : draft.partialDerogation ? 'DEROGATION_REQUIRED' : 'ALLOWED',
      discountOffer: !draft.discount ? null : {
        label: draft.discountLabel.trim(), value: draft.discountUnit === 'percentage' ? { percentage: draft.discountValue } : { amount: draft.discountValue },
        validUntil: draft.discountUntil || null, derogationRequired: draft.discountDerogation
      }
    }
  };
}

/** Résumé d'une ligne pour la liste des modèles. */
export function paymentModelSummary(terms: PaymentPlanTerms): string {
  const count = terms.installments?.length ?? 0;
  if (terms.mode === 'INSTALLMENTS') return `${count} tranche${count > 1 ? 's' : ''}`;
  if (terms.mode === 'PERIODIC') return 'Paiement périodique';
  return terms.mode === 'DEFERRED' ? 'Paiement différé' : 'Paiement en une fois';
}
