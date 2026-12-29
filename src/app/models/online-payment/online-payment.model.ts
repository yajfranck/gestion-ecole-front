export type OnlinePaymentStatus = 'PENDING' | 'RECORDED' | 'TO_REVIEW' | 'RESOLVED' | 'FAILED' | 'CANCELED' | 'EXPIRED';

export interface GuardianOnlinePayment {
  id: string;
  chargeId: string;
  feeName: string;
  amount: number;
  currency: string;
  methodCode: string;
  status: OnlinePaymentStatus;
  authorizationUrl: string | null;
  /** Paiement enregistré, donc reçu disponible. */
  paymentId: string | null;
  createdAt: string;
}

export interface OnlinePaymentOptions {
  available: boolean;
  methods: { code: string; name: string }[];
  balance: number;
  expectedAmount: number;
  currency: string;
  partialAllowed: boolean;
  pending: GuardianOnlinePayment | null;
}

export interface OnlinePaymentRequest { amount: number; methodCode: string; phone: string }

export interface OnlinePaymentSettings {
  /** La plateforme sait chiffrer les clés des écoles. */
  ready: boolean;
  configured: boolean;
  keyHint: string | null;
  testMode: boolean;
  configuredAt: string | null;
  toReview: number;
}

export interface StaffOnlinePayment {
  id: string;
  studentId: string;
  studentName: string | null;
  feeName: string;
  amount: number;
  currency: string;
  methodCode: string;
  status: OnlinePaymentStatus;
  issue: string | null;
  providerReference: string | null;
  paymentId: string | null;
  createdAt: string;
  completedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}

export const ONLINE_PAYMENT_TONES: Readonly<Record<OnlinePaymentStatus, string>> = {
  PENDING: 'status-warning', RECORDED: 'status-success', TO_REVIEW: 'status-warning', RESOLVED: 'status-neutral', FAILED: 'status-danger', CANCELED: 'status-neutral', EXPIRED: 'status-neutral'
};

export const GUARDIAN_ONLINE_PAYMENT_LABELS: Readonly<Record<OnlinePaymentStatus, string>> = {
  PENDING: 'En attente', RECORDED: 'Payé', TO_REVIEW: 'Reçu, à vérifier par l’école', RESOLVED: 'Traité par l’école', FAILED: 'Échoué', CANCELED: 'Annulé', EXPIRED: 'Expiré'
};

export const STAFF_ONLINE_PAYMENT_LABELS: Readonly<Record<OnlinePaymentStatus, string>> = {
  PENDING: 'En attente', RECORDED: 'Reçu créé', TO_REVIEW: 'À vérifier', RESOLVED: 'Classé', FAILED: 'Échoué', CANCELED: 'Annulé', EXPIRED: 'Expiré'
};

/** Motifs d'un paiement encaissé que le serveur n'a pas pu imputer. */
export const ONLINE_PAYMENT_ISSUES: Readonly<Record<string, string>> = {
  BALANCE_EXCEEDED: 'Le montant reçu dépasse le reste à payer du frais.',
  AMOUNT_MISMATCH: 'Le montant ou la devise reçus diffèrent de la demande.',
  FEE_UNAVAILABLE: 'Le frais n’est plus payable.',
  PAYMENT_ORDER_BLOCKED: 'Un autre frais doit être réglé avant celui-ci.',
  PARTIAL_PAYMENT_REFUSED: 'Le modèle de paiement refuse ce montant partiel.',
  PAYMENT_DEROGATION_REQUIRED: 'Ce montant partiel exige une dérogation.'
};

export const ONLINE_PAYMENT_ERRORS: Readonly<Record<string, string>> = {
  INVALID_AMOUNT: 'Montant refusé : un nombre entier d’au moins 100 FCFA, sans dépasser le reste à payer.',
  INVALID_PHONE: 'Saisissez un numéro mobile camerounais, par exemple 699 11 22 33.',
  INVALID_KEY: 'Clé refusée par Notch Pay. Copiez la clé publique affichée dans votre compte.',
  TEST_KEY_REFUSED: 'Cette clé est une clé de test. Utilisez la clé publique de production.',
  PROVIDER_UNAVAILABLE: 'Le service de paiement ne répond pas. Aucun montant n’a été débité. Réessayez plus tard.',
  ENCRYPTION_NOT_CONFIGURED: 'La plateforme n’est pas encore prête pour le paiement en ligne.',
  ONLINE_PAYMENT_UNAVAILABLE: 'Le paiement en ligne n’est pas disponible pour ce frais.',
  METHOD_UNAVAILABLE: 'Ce moyen de paiement n’est plus proposé par l’école.',
  PAYMENT_IN_PROGRESS: 'Un paiement est déjà en attente pour ce frais.',
  NOT_REVIEWABLE: 'Ce paiement a déjà été traité.'
};
