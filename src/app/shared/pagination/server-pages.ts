import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import type { Observable, Subscription } from 'rxjs';
import type { Page, PageInfo } from '../../models/page/page.model';

const SEARCH_DELAY_MS = 350;

export interface ServerPagesOptions<F extends { search?: string }, P extends Page<unknown>> {
  /** Établissement, année, élève… : la liste est vidée quand il change. `null` : rien à charger. */
  scope: () => string | null;
  /** Critères de recherche ; tout changement ramène à la première page. */
  filters: () => F;
  load: (filters: F, page: number) => Observable<P>;
}

export interface ServerPages<P extends Page<unknown>> {
  readonly page: Signal<P | null>;
  readonly rows: Signal<P['content']>;
  readonly info: Signal<PageInfo>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<unknown>;
  go(page: number): void;
  /** Relit la page affichée, sans masquer les lignes. */
  reload(): void;
  /** Met à jour les lignes affichées sans les relire. */
  update(change: (page: P) => P): void;
}

/**
 * Recherche et pagination faites par le serveur : une seule page est chargée à la fois.
 * La saisie de `search` est temporisée ; une demande en cours est annulée par la suivante.
 * À appeler dans un contexte d'injection.
 */
export function serverPages<F extends { search?: string }, P extends Page<unknown>>(options: ServerPagesOptions<F, P>): ServerPages<P> {
  const page = signal<P | null>(null);
  const loading = signal(false);
  const error = signal<unknown>(null);
  let scope: string | null = null;
  let applied: { filters: F; key: string } | null = null;
  let asked = 0;
  let request: Subscription | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => { clearTimeout(timer); request?.unsubscribe(); };
  const run = (target: number): void => {
    cancel();
    if (scope === null || !applied) return;
    asked = target;
    loading.set(true);
    error.set(null);
    request = options.load(applied.filters, target).subscribe({
      next: result => {
        // La page demandée a disparu, par exemple après la suppression de sa dernière ligne.
        if (!result.content.length && target > 0 && result.totalPages <= target) { run(Math.max(0, result.totalPages - 1)); return; }
        page.set(result);
        loading.set(false);
      },
      error: (failure: unknown) => { page.set(null); error.set(failure); loading.set(false); }
    });
  };

  effect(() => {
    const nextScope = options.scope();
    const filters = options.filters();
    untracked(() => {
      const key = JSON.stringify(filters);
      const moved = nextScope !== scope;
      if (!moved && key === applied?.key) return;
      const typing = !moved && !!applied && filters.search !== applied.filters.search;
      scope = nextScope;
      applied = { filters, key };
      cancel();
      if (moved) { page.set(null); error.set(null); }
      if (nextScope === null) { loading.set(false); return; }
      loading.set(true);
      if (typing) timer = setTimeout(() => run(0), SEARCH_DELAY_MS); else run(0);
    });
  });
  inject(DestroyRef).onDestroy(cancel);

  const empty: PageInfo = { page: 0, first: true, last: true, totalElements: 0, totalPages: 0 };
  return {
    page: page.asReadonly(),
    rows: computed(() => page()?.content ?? []),
    info: computed(() => page() ?? empty),
    loading: loading.asReadonly(),
    error: error.asReadonly(),
    go: target => run(target),
    reload: () => run(asked),
    update: change => page.update(current => current && change(current))
  };
}
