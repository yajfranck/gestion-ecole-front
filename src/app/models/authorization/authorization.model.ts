import { SchoolModule } from '../school-module/school-module.model';

/**
 * Droits renvoyés par `POST /login` et `POST /refresh`, hors du JWT.
 * - `permissions` : toutes les autorités du compte, sans périmètre ;
 * - `platformPermissions` : renseigné seulement pour un compte plateforme ;
 * - `establishmentPermissions` : droits par établissement où le compte est membre actif du personnel,
 *   ainsi que les établissements des enfants d'un compte tuteur.
 * - `disabledModules` : modules coupés par la plateforme, pour les seules écoles concernées.
 */
export interface AuthorizationSnapshot {
  permissions: string[];
  platformScope: boolean;
  platformPermissions: string[];
  establishmentPermissions: Record<string, string[]>;
  /** Absent d'une session enregistrée avant l'ajout de ce champ. */
  disabledModules?: Record<string, SchoolModule[]>;
}
