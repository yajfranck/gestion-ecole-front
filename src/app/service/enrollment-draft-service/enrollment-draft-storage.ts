import { InjectionToken } from '@angular/core';

export const ENROLLMENT_DRAFT_STORAGE = new InjectionToken<Storage | null>('ENROLLMENT_DRAFT_STORAGE', {
  providedIn: 'root', factory: () => { try { return localStorage; } catch { return null; } }
});
export const ENROLLMENT_DRAFT_PREFIX = 'gestion-ecole.enrollment-drafts.v1:';
const DRAFT_LIFETIME = 7 * 24 * 60 * 60 * 1000;

/** Une date illisible ou très en avance ne doit pas rendre un brouillon éternel. */
export function draftExpired(updatedAt: unknown): boolean {
  const age = typeof updatedAt === 'string' ? Math.abs(Date.now() - Date.parse(updatedAt)) : NaN;
  return !(age < DRAFT_LIFETIME);
}

/** Les informations de santé ne quittent jamais la mémoire : aucun niveau du brouillon ne les écrit. */
export function serializeDrafts(drafts: readonly unknown[]): string {
  return JSON.stringify(drafts, (key, value: unknown) => key === 'healthNotes' ? undefined : value);
}

export function omitsHealthNotes(draft: unknown): boolean {
  const { identity, healthNotesOmitted } = draft as { identity?: { healthNotes?: unknown } | null; healthNotesOmitted?: unknown };
  return healthNotesOmitted === true || identity?.healthNotes != null;
}

/** Au démarrage, pour tous les comptes de l'appareil : retire les notes de santé déjà écrites et les brouillons expirés. */
export function cleanEnrollmentDrafts(storage: Storage | null): void {
  if (!storage) return;
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((key): key is string => !!key?.startsWith(ENROLLMENT_DRAFT_PREFIX));
    for (const key of keys) {
      const raw = storage.getItem(key);
      let values: unknown;
      try { values = JSON.parse(raw ?? ''); } catch { values = null; }
      const kept = (Array.isArray(values) ? values as unknown[] : [])
        .filter(item => !!item && typeof item === 'object' && !draftExpired((item as { updatedAt?: unknown }).updatedAt))
        .map(item => omitsHealthNotes(item) ? { ...item as object, healthNotesOmitted: true } : item);
      const cleaned = serializeDrafts(kept);
      // Réécrire échoue si le stockage est plein : retirer d'abord garantit l'effacement des notes.
      if (!kept.length) storage.removeItem(key);
      else if (cleaned !== raw) { storage.removeItem(key); storage.setItem(key, cleaned); }
    }
  } catch { /* Stockage indisponible : rien à nettoyer. */ }
}
