export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  /** Durée en millisecondes ; 0 conserve le toast jusqu’à sa fermeture. */
  duration?: number;
  title?: string;
  /** `false` : la page Notifications montre déjà cette information. */
  record?: boolean;
}

/** Message déjà affiché, conservé pour la page Notifications jusqu'à la déconnexion. */
export interface ToastRecord extends ToastNotification { readonly shownAt: Date }

export interface ToastNotification {
  readonly id: number;
  readonly type: ToastType;
  readonly title: string;
  readonly message: string;
}
