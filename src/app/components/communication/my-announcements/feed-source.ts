import { signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { apiError } from '../../../shared/api-error';

export interface FeedEntry {
  readonly id: string;
  /** Date ISO : la liste va de la plus récente à la plus ancienne. */
  readonly at: string;
  readonly title: string;
  readonly detail: string | null;
  readonly badge: string | null;
  readonly tone: string;
  /** Annonce : corps à déplier et état de lecture. */
  readonly announcement?: { readonly id: string; readonly body: string; readonly read: boolean };
}

/** Origine paginée de la liste ; chaque page est déjà triée par le serveur. */
export class FeedSource {
  readonly entries = signal<readonly FeedEntry[]>([]);
  readonly hasMore = signal(true);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private page = 0;
  private request: Subscription | null = null;

  constructor(private readonly fetch: (page: number) => Observable<{ readonly entries: readonly FeedEntry[]; readonly last: boolean }>) {}

  load(): void {
    if (this.loading() || !this.hasMore()) return;
    this.loading.set(true);
    this.error.set(null);
    this.request = this.fetch(this.page).subscribe({
      next: result => {
        // Un ajout entre deux lectures décale les pages : ne rien répéter.
        this.entries.update(current => [...current, ...result.entries.filter(item => !current.some(known => known.id === item.id))]);
        this.page++;
        this.hasMore.set(!result.last);
        this.loading.set(false);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  /** Date en dessous de laquelle des éléments plus récents peuvent encore manquer. */
  reachedAt(): number { return this.hasMore() && this.entries().length ? Date.parse(this.entries().at(-1)!.at) : -Infinity; }

  stop(): void { this.request?.unsubscribe(); }
}
