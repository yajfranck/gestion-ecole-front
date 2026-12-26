/** Abonnement de l'école au logiciel : sans aucun lien avec les frais scolaires. */
export type SubscriptionStatus = 'TRIAL' | 'PENDING_PAYMENT' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED' | 'EXPIRED';
export type BillingPeriod = 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type InvoiceStatus = 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
export type SaasPaymentMethod = 'BANK_TRANSFER' | 'DEPOSIT' | 'MOBILE_MONEY' | 'CASH' | 'OTHER';

export interface Subscription {
  id: string;
  establishmentId: string;
  establishmentName: string;
  offerId: string;
  offerCode: string;
  offerName: string;
  status: SubscriptionStatus;
  price: number;
  currency: string;
  billingPeriod: BillingPeriod;
  startsOn: string;
  trialEndsOn: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  graceDays: number;
  /** Quotas : `null` signifie illimité. */
  maxActiveStudents: number | null;
  maxStaff: number | null;
  maxCampuses: number | null;
  usage: { activeStudents: number; staff: number; campuses: number };
  balanceDue: number;
  createdBy: string;
  createdAt: string;
}

export interface SaasPayment {
  id: string;
  amount: number;
  method: SaasPaymentMethod;
  reference: string | null;
  paidOn: string;
  recordedBy: string;
  recordedAt: string;
  reversedAt: string | null;
  reversalReason: string | null;
}

export interface SaasInvoice {
  id: string;
  number: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  currency: string;
  issuedOn: string;
  dueOn: string;
  paidAmount: number;
  balance: number;
  status: InvoiceStatus;
  payments: SaasPayment[];
}

export interface SubscriptionEvent {
  id: string;
  action: string;
  fromStatus: SubscriptionStatus | null;
  toStatus: SubscriptionStatus | null;
  actor: string | null;
  details: string | null;
  createdAt: string;
}

/** Vue de l'école sur son propre abonnement ; `subscription` est nul sans abonnement. */
export interface SchoolSubscription {
  subscription: Subscription | null;
  invoices: SaasInvoice[];
  readOnly: boolean;
  dueSoon: boolean;
}

export interface CreateSubscriptionRequest {
  offerId: string;
  price: number;
  currency: string;
  billingPeriod: BillingPeriod;
  startsOn: string;
  trialEndsOn?: string;
  graceDays: number;
  paymentTermDays: number;
  maxActiveStudents?: number;
  maxStaff?: number;
  maxCampuses?: number;
}

/** Remplace les trois limites ; `null` signifie illimité. */
export type SubscriptionQuotas = Pick<Subscription, 'maxActiveStudents' | 'maxStaff' | 'maxCampuses'>;

export interface RecordSaasPaymentRequest {
  amount: number;
  method: SaasPaymentMethod;
  reference?: string;
  paidOn: string;
}

export const SUBSCRIPTION_STATUS_LABELS: Readonly<Record<SubscriptionStatus, string>> = {
  TRIAL: 'Essai', PENDING_PAYMENT: 'En attente de paiement', ACTIVE: 'Actif', PAST_DUE: 'En retard',
  SUSPENDED: 'Suspendu', CANCELLED: 'Résilié', EXPIRED: 'Expiré'
};
export const BILLING_PERIOD_LABELS: Readonly<Record<BillingPeriod, string>> = { MONTHLY: 'Mensuel', QUARTERLY: 'Trimestriel', YEARLY: 'Annuel' };
export const INVOICE_STATUS_LABELS: Readonly<Record<InvoiceStatus, string>> = {
  ISSUED: 'À payer', PARTIALLY_PAID: 'Payée en partie', PAID: 'Payée', CANCELLED: 'Annulée'
};
export const SAAS_PAYMENT_METHOD_LABELS: Readonly<Record<SaasPaymentMethod, string>> = {
  BANK_TRANSFER: 'Virement', DEPOSIT: 'Dépôt bancaire', MOBILE_MONEY: 'Mobile money', CASH: 'Espèces', OTHER: 'Autre'
};

/** Couleur du badge selon l'état. */
export function subscriptionTone(status: SubscriptionStatus): string {
  if (status === 'ACTIVE') return 'status-success';
  if (status === 'TRIAL') return 'status-info';
  return status === 'PENDING_PAYMENT' || status === 'PAST_DUE' ? 'status-warning' : status === 'SUSPENDED' ? 'status-danger' : 'status-neutral';
}
