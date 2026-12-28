import { HttpErrorResponse } from '@angular/common/http';

export const PERMISSION_NOT_HELD_MESSAGE = 'Vous ne pouvez pas attribuer des droits que vous n’avez pas.';

/** Poste, rôle ou changement de son propre poste qui donnerait plus de droits que l'appelant n'en a. */
export function permissionNotHeld(error: unknown): string | null {
  return error instanceof HttpErrorResponse && error.status === 403 && error.error?.code === 'PERMISSION_NOT_HELD' ? PERMISSION_NOT_HELD_MESSAGE : null;
}
