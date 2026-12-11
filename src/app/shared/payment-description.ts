export function paymentDescriptionError(method: string, description: string | null | undefined): string | null {
  return method.toUpperCase() === 'OTHER' && (!description?.trim() || description.trim().length > 500)
    ? 'Pour le moyen de paiement Autre, renseignez une description de 1 à 500 caractères.' : null;
}
