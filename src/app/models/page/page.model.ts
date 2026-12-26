/** Lignes par page dans tous les tableaux et toutes les listes paginées. */
export const DEFAULT_PAGE_SIZE = 10;

export interface Page<T> {
  content: T[];
  page: number;
  first: boolean;
  last: boolean;
  totalElements: number;
  totalPages: number;
}

/** Ce que la pagination affiche ; les totaux valent `null` quand le serveur ne les renvoie pas. */
export interface PageInfo {
  readonly page: number;
  readonly first: boolean;
  readonly last: boolean;
  readonly totalElements: number | null;
  readonly totalPages: number | null;
  readonly content?: readonly unknown[];
}

/** Pour les réponses qui ne donnent que le numéro de page, la taille et le total. */
export function pageInfoOf(page: number, size: number, totalElements: number): PageInfo {
  const totalPages = Math.ceil(totalElements / size);
  return { page, first: page === 0, last: page >= totalPages - 1, totalElements, totalPages };
}
