import type { FeePaymentDraft, FeePaymentPreview } from '../models/payment-schedule/fee-payment.model';
import type { PaymentPlanTerms, PlanItem } from '../models/payment-schedule/payment-schedule.model';

export function newFeePayment(): FeePaymentDraft {
  return {
    mode: 'FULL', dueDate: '', graceDays: 0, deposit: null, depositPercentage: false,
    depositRequired: false, minimum: null, items: [], periodicity: 'MONTHLY',
    startsOn: '', endsOn: '', installmentCount: null, paymentDay: null, recurring: false,
  };
}

function money(value: number | null, positive = false): boolean {
  return value !== null && Number.isFinite(value) && value >= (positive ? 0.01 : 0)
    && value <= 9999999999.99 && Math.abs(value * 100 - Math.round(value * 100)) < 0.0001;
}

function percentage(value: number | null): boolean {
  return value !== null && Number.isFinite(value) && value >= 0 && value <= 100
    && Math.abs(value * 10000 - Math.round(value * 10000)) < 0.0001;
}

function validDate(value: string, start: string, end: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    && (!start || value >= start) && (!end || value <= end);
}

function integer(value: number | null, min: number, max: number): boolean {
  return value !== null && Number.isInteger(value) && value >= min && value <= max;
}

// Calculate from the original start date so that February never shifts later months.
function periodicDates(draft: FeePaymentDraft): string[] {
  const start = new Date(`${draft.startsOn}T00:00:00Z`);
  const dates: string[] = [];
  const months = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUAL: 6 };
  for (let index = 0; index < 501; index++) {
    let cursor: Date;
    if (draft.periodicity === 'WEEKLY') {
      cursor = new Date(start);
      cursor.setUTCDate(start.getUTCDate() + index * 7);
    } else {
      const interval = months[draft.periodicity as keyof typeof months];
      if (!interval) return [];
      const month = start.getUTCMonth() + interval * index;
      const lastDay = new Date(Date.UTC(start.getUTCFullYear(), month + 1, 0)).getUTCDate();
      cursor = new Date(Date.UTC(start.getUTCFullYear(), month, Math.min(draft.paymentDay ?? start.getUTCDate(), lastDay)));
    }
    const date = cursor.toISOString().slice(0, 10);
    if (date > draft.endsOn || (draft.installmentCount !== null && dates.length === draft.installmentCount)) break;
    if (date >= draft.startsOn) dates.push(date);
  }
  return dates;
}

export function previewFeePayment(draft: FeePaymentDraft, price: number | null, start: string, end: string): FeePaymentPreview {
  const invalid = (error: string): FeePaymentPreview => ({ error, terms: null, dueDate: '', total: 0, minimum: 0, installments: [] });
  if (!money(price, true)) return invalid('Saisissez un montant positif avec deux décimales au plus.');
  if (!['FULL', 'DEFERRED', 'INSTALLMENTS', 'PERIODIC'].includes(draft.mode)) return invalid('Choisissez un règlement.');
  if (!integer(draft.graceDays, 0, 365)) return invalid('Le délai de grâce doit être un nombre entier entre 0 et 365 jours.');
  if (draft.deposit !== null && !(draft.depositPercentage ? percentage(draft.deposit) : money(draft.deposit))) return invalid('Vérifiez la valeur de l’acompte (pourcentage entre 0 et 100, quatre décimales au plus).');
  if (draft.minimum !== null && !money(draft.minimum)) return invalid('Le minimum immédiat doit être un montant positif ou nul avec deux décimales au plus.');

  let dates: string[] = [];
  const custom = draft.mode === 'PERIODIC' && draft.periodicity === 'CUSTOM';
  const detailed = draft.mode === 'INSTALLMENTS' || custom;
  const paymentDay = custom || draft.periodicity === 'WEEKLY' ? null : draft.paymentDay;
  if (detailed) {
    if (!draft.items.length || draft.items.length > 500) return invalid('Ajoutez entre 1 et 500 échéances.');
    if (draft.items.some(item => !item.label.trim() || item.label.length > 120 || !validDate(item.dueDate, start, end))) return invalid('Chaque échéance exige un libellé et une date dans l’année scolaire.');
    dates = draft.items.map(item => item.dueDate);
  } else if (draft.mode !== 'PERIODIC') {
    if (!validDate(draft.dueDate, start, end)) return invalid('Choisissez la date limite du règlement dans l’année scolaire.');
    dates = [draft.dueDate];
  }
  if (draft.mode === 'PERIODIC') {
    if (!validDate(draft.startsOn, start, end) || !validDate(draft.endsOn, start, end) || draft.endsOn < draft.startsOn) return invalid('Renseignez une période ordonnée dans l’année scolaire.');
    if (draft.installmentCount !== null && !integer(draft.installmentCount, 1, 500)) return invalid('Le nombre de versements doit être un entier entre 1 et 500.');
    if (paymentDay !== null && !integer(paymentDay, 1, 31)) return invalid('Le jour de paiement doit être un entier entre 1 et 31.');
    if (!custom) dates = periodicDates(draft);
    if (!dates.length || dates.length > 500 || (draft.installmentCount !== null && dates.length !== draft.installmentCount)) return invalid('La période doit contenir de 1 à 500 échéances et correspondre au nombre de versements demandé.');
    if (custom && dates.some((date, index) => date < draft.startsOn || date > draft.endsOn || (index > 0 && date <= dates[index - 1]))) return invalid('Les dates personnalisées doivent être ordonnées, distinctes et comprises dans la période.');
  }

  const totalCents = Math.round(price! * 100) * (draft.mode === 'PERIODIC' && draft.recurring ? dates.length : 1);
  if (!money(totalCents / 100, true)) return invalid('Le montant total dépasse la limite autorisée.');
  const depositCents = draft.deposit === null ? 0 : draft.depositPercentage
    ? Number((BigInt(totalCents) * BigInt(Math.round(draft.deposit * 10000)) + 500000n) / 1000000n)
    : Math.round(draft.deposit * 100);
  if (depositCents > totalCents || (draft.depositRequired && depositCents <= 0)) return invalid('L’acompte obligatoire doit être positif et l’acompte ne peut pas dépasser le total.');
  const balance = totalCents - depositCents;
  const installments: FeePaymentPreview['installments'][number][] = depositCents > 0
    ? [{ label: 'Acompte', amount: depositCents / 100, dueDate: null, requiredAtEnrollment: draft.depositRequired }] : [];
  const customValues = custom && draft.items.some(item => item.value !== null);
  let items: PlanItem[] = [];
  if (detailed) {
    if (draft.items.some(item => (draft.mode === 'INSTALLMENTS' || customValues || item.value !== null)
      && !(item.percentage ? percentage(item.value) : money(item.value, true)))) return invalid('Renseignez une valeur valide pour chaque échéance, ou laissez toutes les valeurs personnalisées vides pour une répartition égale.');
    items = draft.items.map(item => ({
      label: item.label.trim(), value: item.value === null ? null : item.percentage ? { percentage: item.value, basis: 'BALANCE_AFTER_DEPOSIT' } : { amount: item.value },
      due: { anchor: 'FIXED', date: item.dueDate }, requiredAtEnrollment: draft.mode === 'INSTALLMENTS' && item.requiredAtEnrollment, graceDays: draft.graceDays!,
    }));
  } else if (draft.mode !== 'PERIODIC') {
    items = [{ label: 'Solde', due: { anchor: 'FIXED', date: draft.dueDate }, graceDays: draft.graceDays! }];
  }
  let cents: number[];
  if (draft.mode === 'INSTALLMENTS' || customValues) {
    const raw = draft.items.map(item => item.percentage
      ? BigInt(balance) * BigInt(Math.round(item.value! * 10000))
      : BigInt(Math.round(item.value! * 100)) * 1000000n);
    if (raw.reduce((sum, value) => sum + value, 0n) !== BigInt(balance) * 1000000n) return invalid('La somme des échéances doit couvrir exactement le solde après acompte.');
    let assigned = 0;
    cents = raw.map((value, index) => {
      const amount = index === raw.length - 1 && draft.items[index].percentage ? balance - assigned : Number((value + 500000n) / 1000000n);
      assigned += amount;
      return amount;
    });
    if (balance > 0 && (cents.some(amount => amount <= 0) || assigned !== balance)) return invalid('Les montants des échéances doivent être positifs et couvrir le solde après arrondi.');
  } else {
    const each = Math.floor(balance / dates.length);
    cents = dates.map((_, index) => index === dates.length - 1 ? balance - each * index : each);
    if (balance > 0 && each <= 0) return invalid('Le montant est trop faible pour ce nombre de versements.');
  }
  if (balance > 0) dates.forEach((date, index) => installments.push({
    label: draft.mode === 'INSTALLMENTS' ? draft.items[index].label.trim() : draft.mode === 'PERIODIC' ? `Échéance ${index + 1}` : 'Solde',
    amount: cents[index] / 100, dueDate: date,
    requiredAtEnrollment: draft.mode === 'FULL' || (draft.mode === 'INSTALLMENTS' && draft.items[index].requiredAtEnrollment),
  }));
  const mandatory = Math.round(installments.filter(item => item.requiredAtEnrollment).reduce((sum, item) => sum + item.amount, 0) * 100);
  const minimum = Math.max(Math.round((draft.minimum ?? 0) * 100), mandatory);
  if (minimum > totalCents) return invalid('Le minimum immédiat ne peut pas dépasser le montant total.');
  return {
    error: null, dueDate: [...dates].sort().at(-1)!, total: totalCents / 100, minimum: minimum / 100, installments,
    terms: {
      mode: draft.mode, chargeMode: draft.mode === 'PERIODIC' && draft.recurring ? 'RECURRING' : 'ANNUAL',
      deposit: draft.deposit === null ? null : draft.depositPercentage ? { percentage: draft.deposit, basis: 'TOTAL' } : { amount: draft.deposit },
      depositRequired: draft.depositRequired, minimumAtEnrollment: draft.minimum === null ? null : { amount: draft.minimum },
      fullPaymentBeforeConfirmation: draft.mode === 'FULL', graceDays: draft.graceDays!, installments: items,
      ...(draft.mode === 'PERIODIC' ? { periodicity: draft.periodicity, startsOn: draft.startsOn, endsOn: draft.endsOn, installmentCount: draft.installmentCount, paymentDay } : {}),
    },
  };
}

/** Règles sans leurs valeurs par défaut, pour comparer deux écritures équivalentes. */
function withoutDefaults(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutDefaults);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .map(([key, item]) => [key, withoutDefaults(item)] as const)
    .filter(([, item]) => item !== null && item !== undefined && item !== false && item !== 0 && item !== 'ALLOWED' && !(Array.isArray(item) && !item.length))
    .sort(([a], [b]) => a.localeCompare(b)));
}

/** Saisie correspondant à des règles enregistrées ; `null` si le formulaire ne peut pas toutes les représenter. */
export function feePaymentFromTerms(terms: PaymentPlanTerms, dueDate: string, price: number, start: string, end: string): FeePaymentDraft | null {
  const items = terms.installments ?? [];
  const detailed = terms.mode === 'INSTALLMENTS' || (terms.mode === 'PERIODIC' && terms.periodicity === 'CUSTOM');
  const draft: FeePaymentDraft = {
    ...newFeePayment(), mode: terms.mode, dueDate: (detailed ? null : items[0]?.due.date) ?? dueDate, graceDays: terms.graceDays ?? 0,
    deposit: terms.deposit?.percentage ?? terms.deposit?.amount ?? null, depositPercentage: terms.deposit?.percentage != null,
    depositRequired: terms.depositRequired ?? false, minimum: terms.minimumAtEnrollment?.amount ?? null,
    items: detailed ? items.map((item, index) => ({
      id: index + 1, label: item.label, value: item.value?.percentage ?? item.value?.amount ?? null, percentage: item.value?.percentage != null,
      dueDate: item.due.date ?? '', requiredAtEnrollment: item.requiredAtEnrollment ?? false
    })) : [],
    periodicity: terms.periodicity ?? 'MONTHLY', startsOn: terms.startsOn ?? '', endsOn: terms.endsOn ?? '',
    installmentCount: terms.installmentCount ?? null, paymentDay: terms.paymentDay ?? null, recurring: terms.chargeMode === 'RECURRING'
  };
  const rebuilt = previewFeePayment(draft, price, start, end).terms;
  return rebuilt && JSON.stringify(withoutDefaults(rebuilt)) === JSON.stringify(withoutDefaults(terms)) ? draft : null;
}
