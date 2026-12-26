/** Conversions entre un instant UTC du serveur et un champ `datetime-local`, exprimé dans le fuseau de l'appareil. */
export function toLocalInput(instant: string | null | undefined): string {
  const date = instant ? new Date(instant) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Mention à placer près d'une heure saisie : elle est lue dans le fuseau de l'appareil. */
export function deviceTimeZoneHint(): string {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone ? `Heure de votre appareil (${zone.replaceAll('_', ' ')}).` : 'Heure de votre appareil.';
}

export function toInstant(local: string): string | null {
  // Sans décalage explicite, JavaScript lit cette forme comme une heure locale.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(local)) return null;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
