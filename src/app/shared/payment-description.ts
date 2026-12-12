/** Moyen présélectionné : « Autre » exige une description, il n'est proposé d'office que s'il est seul. */
export function defaultPaymentMethod(methods: readonly { readonly code: string }[]): string {
  return (methods.find(method => method.code === 'CASH') ?? methods.find(method => method.code !== 'OTHER') ?? methods[0])?.code ?? '';
}

export function paymentDescriptionError(method: string, description: string | null | undefined): string | null {
  return method.toUpperCase() === 'OTHER' && (!description?.trim() || description.trim().length > 500)
    ? 'Pour le moyen de paiement Autre, renseignez une description de 1 à 500 caractères.' : null;
}
