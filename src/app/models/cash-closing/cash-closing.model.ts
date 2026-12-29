export interface OpenCashLine {
  paymentMethodCode: string;
  paymentMethodName: string;
  currency: string;
  received: number;
  /** Annulations et remboursements, en valeur positive. */
  returned: number;
  expected: number;
}

/** Mouvements du caissier connecté, absents de toute clôture. */
export interface OpenCashDesk { cashier: string; since: string; operations: number; lines: OpenCashLine[] }

export interface CashClosingLine extends OpenCashLine { openingFloat: number; counted: number; difference: number }

export interface CashClosing {
  id: string;
  /** Clôture de l’utilisateur connecté : il ne peut pas la contresigner. */
  own: boolean;
  cashier: string;
  periodStart: string;
  closedAt: string;
  comment: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  verificationComment: string | null;
  lines: CashClosingLine[];
}

export interface CloseCashDeskRequest {
  /** `expected` : montant affiché ; le serveur refuse si la caisse a bougé depuis. */
  lines: { paymentMethodCode: string; currency: string; expected: number; openingFloat: number; counted: number }[];
  comment: string | null;
}

export const CASH_METHOD = 'CASH';

export const CASH_CLOSING_ERRORS: Readonly<Record<string, string>> = {
  NOTHING_TO_CLOSE: 'Aucun mouvement à clôturer.',
  CASH_MOVED: 'La caisse a bougé depuis l’affichage. Les montants attendus sont actualisés : vérifiez votre comptage.',
  DIFFERENCE_COMMENT_REQUIRED: 'Expliquez l’écart constaté.',
  SELF_VERIFICATION: 'Une autre personne doit contresigner votre clôture.',
  ALREADY_VERIFIED: 'Cette clôture est déjà contresignée.'
};
