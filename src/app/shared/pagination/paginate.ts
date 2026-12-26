import { computed, linkedSignal, type Signal } from '@angular/core';
import { DEFAULT_PAGE_SIZE, pageInfoOf, type PageInfo } from '../../models/page/page.model';

export interface LocalPages<T> {
  /** Lignes de la page affichée. */
  readonly rows: Signal<readonly T[]>;
  readonly info: Signal<PageInfo>;
  go(page: number): void;
  /** Ouvre la page qui contient la première ligne correspondante. */
  reveal(match: (item: T) => boolean): void;
}

/**
 * Pagine une liste déjà chargée en entier. La page reste la même quand la liste est relue,
 * recule si elle n'existe plus, et revient au début lorsque `resetOn` change (filtre, recherche).
 */
export function paginate<T>(source: () => readonly T[], resetOn: () => unknown = () => null): LocalPages<T> {
  const requested = linkedSignal({ source: resetOn, computation: () => 0 });
  const page = computed(() => Math.min(requested(), Math.max(0, Math.ceil(source().length / DEFAULT_PAGE_SIZE) - 1)));
  const rows = computed(() => source().slice(page() * DEFAULT_PAGE_SIZE, (page() + 1) * DEFAULT_PAGE_SIZE));
  return {
    rows,
    info: computed(() => ({ ...pageInfoOf(page(), DEFAULT_PAGE_SIZE, source().length), content: rows() })),
    go: target => requested.set(target),
    reveal: match => {
      const index = source().findIndex(match);
      if (index >= 0) requested.set(Math.floor(index / DEFAULT_PAGE_SIZE));
    }
  };
}
