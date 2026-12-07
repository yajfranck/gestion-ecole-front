export interface Page<T> {
  content: T[];
  page: number;
  first: boolean;
  last: boolean;
  totalElements: number;
  totalPages: number;
}
