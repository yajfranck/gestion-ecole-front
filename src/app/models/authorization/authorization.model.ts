/**
 * Droits renvoyés par `POST /login` et `POST /refresh`, hors du JWT.
 * - `permissions` : toutes les autorités du compte, sans périmètre ;
 * - `platformPermissions` : renseigné seulement pour un compte plateforme ;
 * - `establishmentPermissions` : droits par établissement où le compte est membre actif du personnel,
 *   ainsi que les établissements des enfants d'un compte tuteur.
 */
export interface AuthorizationSnapshot {
  permissions: string[];
  platformScope: boolean;
  platformPermissions: string[];
  establishmentPermissions: Record<string, string[]>;
}
