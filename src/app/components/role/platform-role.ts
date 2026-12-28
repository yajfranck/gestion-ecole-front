/** Suit automatiquement le rôle ADMIN : ni modifiable, ni attribuable par une école. */
export const TECHNICAL_ADMIN_ROLE = 'PLATFORM_TECHNICAL_ADMIN';

const SUPER_ADMIN_PERMISSIONS: ReadonlySet<string> = new Set(['can_technical_admin_create', 'can_technical_admin_update']);

/** Réservée au rôle ADMIN : le serveur refuse de l'ajouter ou de la retirer. */
export function isSuperAdminPermission(code: string): boolean {
  return SUPER_ADMIN_PERMISSIONS.has(code);
}

/** Rôles qu'une école ne peut pas attribuer à un poste. */
export function isReservedRole(code: string): boolean {
  return code === 'ADMIN' || code === 'PARENT' || code === TECHNICAL_ADMIN_ROLE;
}
