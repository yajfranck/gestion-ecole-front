import { Component, computed, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import type { PageInfo } from '../../models/page/page.model';

/** Au-delà, une partie des numéros est remplacée par « … » ; la barre garde ainsi la même largeur. */
const MAX_SLOTS = 7;

/** Position dans la liste et numéros de page, communs à toutes les listes paginées. */
@Component({
  selector: 'app-pagination',
  imports: [LucideChevronLeft, LucideChevronRight],
  templateUrl: './pagination.component.html',
  styleUrl: './pagination.component.css'
})
export class PaginationComponent {
  readonly page = input.required<PageInfo>();
  /** Nom au pluriel des éléments, ex. « annonces ». */
  readonly noun = input.required<string>();
  /** Éléments par page ; à défaut, déduit du contenu de la page. */
  readonly size = input<number | null>(null);
  readonly disabled = input(false);
  readonly pageChange = output<number>();

  protected readonly visible = computed(() => {
    const { first, last, totalPages } = this.page();
    return totalPages === null ? !(first && last) : totalPages > 1;
  });

  /** Rang du premier et du dernier élément affichés ; `null` si la page est vide ou sa taille inconnue. */
  protected readonly range = computed(() => {
    const { page, last, totalElements, content } = this.page();
    const count = content?.length ?? this.size() ?? 0;
    if (!count) return null;
    const size = this.size() ?? (last ? null : count);
    // Dernière page sans taille connue : son contenu se termine au total.
    const from = size !== null ? page * size + 1 : (totalElements ?? count) - count + 1;
    const to = from + count - 1;
    return { from, to: totalElements === null ? to : Math.min(to, totalElements) };
  });

  /** Numéros à afficher, à partir de zéro ; `null` marque une coupure. */
  protected readonly slots = computed<(number | null)[]>(() => {
    const { page, totalPages } = this.page();
    if (totalPages === null) return [];
    if (totalPages <= MAX_SLOTS) return Array.from({ length: totalPages }, (_, index) => index);
    const end = totalPages - 1;
    if (page <= 3) return [0, 1, 2, 3, 4, null, end];
    if (page >= end - 3) return [0, null, end - 4, end - 3, end - 2, end - 1, end];
    return [0, null, page - 1, page, page + 1, null, end];
  });

  protected go(page: number): void {
    if (!this.disabled() && page !== this.page().page) this.pageChange.emit(page);
  }
}
