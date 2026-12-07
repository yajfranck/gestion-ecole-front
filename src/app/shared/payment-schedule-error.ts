import { HttpErrorResponse } from '@angular/common/http';
import { apiError } from './api-error';

const VALIDATION_MESSAGES: Readonly<Record<string, string>> = {
  'No recurring period remains after enrollment': 'Aucune période de paiement ne reste à partir de la date d’inscription. Vérifiez les dates du règlement périodique de ce frais.',
  'Several default plans match this fee; select a paymentPlanId explicitly': 'Plusieurs règlements par défaut correspondent à ce frais. Un règlement doit être choisi explicitement.',
  'Select a paymentPlanId for each fee with multiple plans': 'Choisissez un règlement pour chaque frais proposant plusieurs possibilités.',
  'A reason of at most 1000 characters is required': 'Renseignez le motif de la réduction ou de la dérogation avant de recalculer le règlement.',
  'Installments must sum exactly to the balance after deposit': 'Le total des versements ne correspond pas au solde après acompte. Corrigez le règlement du frais.',
  'Custom periodic values must cover exactly the balance before rounding': 'Les versements personnalisés doivent couvrir exactement le solde après acompte.',
  'Deposit exceeds the gross amount': 'L’acompte dépasse le montant du frais. Corrigez sa règle de règlement.',
  'Deposit exceeds the net amount': 'L’acompte dépasse le montant restant après réduction.',
  'Enrollment minimum exceeds the net amount': 'Le minimum à l’inscription dépasse le montant à payer après réduction.',
  'Discount exceeds the gross amount': 'La réduction ne peut pas dépasser le montant total du frais.',
  'The first installment cannot reference itself': 'La date du premier versement se réfère à elle-même. Corrigez le règlement du frais.',
};

export function paymentScheduleError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return apiError(error);
  const body: unknown = error.error;
  const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null;
  if (typeof detail === 'string') {
    const translated = VALIDATION_MESSAGES[detail.trim()];
    if (translated) return translated;
  }
  return 'Le calcul du règlement a été refusé. Vérifiez les choix, les motifs de dérogation et les règles de paiement des frais concernés, puis réessayez.';
}
