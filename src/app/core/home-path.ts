import { AuthTokens } from './auth.service';
import { tokenAuthorities } from './auth-claims';

/** Première page après la connexion, selon les droits du compte. */
export function homePath(session: AuthTokens | null): string {
  const permissions = tokenAuthorities(session?.accessToken);
  const authorization = session?.authorization;
  // Compte parent créé en ligne : sans école, il commence par en chercher une.
  const withoutSchool = !!authorization && !authorization.platformScope && !Object.keys(authorization.establishmentPermissions ?? {}).length;
  return withoutSchool && permissions.includes('can_guardian_admission_read') ? '/parent/schools'
    : permissions.includes('can_guardian_read_children') && !permissions.includes('can_establishment_read') ? '/parent/children' : '/establishments';
}

/** Adresse demandée avant la connexion, si elle est interne et ne mène pas à l'accueil par défaut. */
export function requestedPath(value: string | null): string | null {
  return value?.startsWith('/') && !value.startsWith('//') && !/^\/(?:dashboard(?:[?#]|$)|$)/.test(value) ? value : null;
}
