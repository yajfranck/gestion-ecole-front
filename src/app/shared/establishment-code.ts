/** Longueur maximale acceptée par le serveur. */
const MAX_LENGTH = 40;

/** Code proposé pour un établissement : son nom en majuscules, sans accent, espace ni ponctuation. */
export function establishmentCode(name: string): string {
  return name.replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, MAX_LENGTH);
}
