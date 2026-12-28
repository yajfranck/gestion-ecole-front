import { HttpErrorResponse } from '@angular/common/http';

/** Délai annoncé par `Retry-After` après un 429, en clair. */
export function retryDelay(error: HttpErrorResponse): string {
  const seconds = Math.ceil(Number(error.headers.get('Retry-After')));
  const [value, unit] = seconds < 60 ? [seconds, 'seconde'] : [Math.ceil(seconds / 60), 'minute'];
  return value > 0 ? `${value} ${unit}${value > 1 ? 's' : ''}` : 'quelques minutes';
}
