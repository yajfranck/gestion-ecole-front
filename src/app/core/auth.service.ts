import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, defer, EMPTY, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { tokenClaims } from './auth-claims';
import { AuthorizationSnapshot } from '../models/authorization/authorization.model';
import { randomId } from '../shared/random-id';
import { WorkspaceContextService } from '../shared/workspace-context.service';
import { environment } from '../../environments/environment';

export interface LoginCredentials {
  login: string;
  password: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AuthTokens {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
  /** Absent uniquement d'une session enregistrée avant l'ajout de ce champ : le rafraîchissement au démarrage la complète. */
  authorization?: AuthorizationSnapshot;
}

export const AUTH_SESSION_STORAGE = new InjectionToken<Storage | null>('AUTH_SESSION_STORAGE', {
  providedIn: 'root',
  factory: () => {
    try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; }
    catch { return null; }
  }
});
const SESSION_KEY = 'gestion-ecole.session';

/** Relie les onglets d'une même session ; `null` si le navigateur ne le permet pas. */
export const AUTH_SESSION_CHANNEL = new InjectionToken<BroadcastChannel | null>('AUTH_SESSION_CHANNEL', {
  providedIn: 'root',
  factory: () => {
    try { return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SESSION_KEY); }
    catch { return null; }
  }
});

type SessionMessage =
  | { type: 'renewed'; refreshToken: string; tokens: AuthTokens }
  | { type: 'logout'; refreshToken: string; sessionId: string | null };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly context = inject(WorkspaceContextService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = environment.apiUrl;
  private refreshRequest: Observable<AuthTokens> | null = null;
  private refreshRequestId: symbol | null = null;
  private refreshRequestRevision: number | null = null;
  private sessionRevision = 0;
  private connection = 0;
  /** Identifiant de la connexion, copié avec sessionStorage lorsqu'un onglet est dupliqué. */
  private sessionId: string | null = null;
  private readonly channel = inject(AUTH_SESSION_CHANNEL);
  private readonly storage = inject(AUTH_SESSION_STORAGE);
  private readonly restoredSession = this.readSession();

  readonly session = signal<AuthTokens | null>(this.restoredSession);
  readonly restoring = signal(!!this.restoredSession);

  constructor() {
    if (!this.channel) return;
    this.channel.onmessage = event => this.receive(event.data as SessionMessage | null);
    inject(DestroyRef).onDestroy(() => this.channel?.close());
  }

  /** Stable d'un renouvellement à l'autre, différent après chaque connexion ou déconnexion. */
  get connectionId(): number { return this.connection; }

  login(credentials: LoginCredentials) { return this.connect('login', credentials); }

  loginWithPhone(phone: string, code: string) { return this.connect('login/phone', { phone, code }); }

  private connect(path: string, body: object) {
    return defer(() => {
      this.clearSession();
      const revision = this.sessionRevision;
      return this.http.post<AuthTokens>(`${this.apiUrl}/${path}`, body)
        .pipe(tap((tokens) => {
          if (revision !== this.sessionRevision) return;
          this.connection++;
          this.sessionId = randomId();
          this.setSession(tokens);
        }));
    });
  }

  ensureSession(): Observable<boolean> {
    if (!this.session()) return of(false);
    const expiry = tokenClaims(this.session()?.accessToken)['exp'];
    if (!this.restoring() && !(typeof expiry === 'number' && expiry * 1000 <= Date.now())) return of(true);
    const connection = this.connection;
    const refreshToken = this.session()?.refreshToken;
    return this.refreshSession().pipe(
      map(() => !!this.session() && !this.restoring()),
      catchError((error: unknown) => {
        // Un autre onglet a renouvelé la session entre-temps : ce refus ne la concerne plus.
        if (connection !== this.connection || this.session()?.refreshToken !== refreshToken) return of(!!this.session() && !this.restoring());
        // Une panne réseau ne doit pas supprimer une session récupérable.
        if (error instanceof HttpErrorResponse && error.status === 401) this.clearSession();
        // Page déjà ouverte : elle reste utilisable hors ligne, le serveur contrôle chaque requête à son retour.
        return of(error instanceof HttpErrorResponse && error.status === 0 && !this.restoring());
      })
    );
  }

  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/user/me/password`, request);
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/password-resets`, { email });
  }

  confirmPasswordReset(request: { token: string; password: string }): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/password-resets/confirm`, request);
  }

  refreshSession(): Observable<AuthTokens> {
    if (this.refreshRequest && this.refreshRequestRevision === this.sessionRevision) {
      return this.refreshRequest;
    }

    const session = this.session();
    if (!session?.refreshToken) {
      return throwError(() => new Error('Aucun refresh token disponible.'));
    }

    const revision = this.sessionRevision;
    const requestId = Symbol();
    this.refreshRequestId = requestId;
    this.refreshRequestRevision = revision;
    this.refreshRequest = this.http
      .post<AuthTokens>(`${this.apiUrl}/refresh`, { refreshToken: session.refreshToken })
      .pipe(
        tap((tokens) => {
          if (this.sessionRevision === revision) {
            this.setSession(tokens);
            this.send({ type: 'renewed', refreshToken: session.refreshToken, tokens });
          }
        }),
        finalize(() => {
          if (this.refreshRequestId === requestId) {
            this.refreshRequest = null;
            this.refreshRequestId = null;
            this.refreshRequestRevision = null;
          }
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );

    return this.refreshRequest;
  }

  /**
   * La session locale s'efface tout de suite ; la révocation serveur est tentée sans bloquer ni signaler d'échec.
   * `revoke` à false : le serveur a déjà refusé ce jeton de rafraîchissement, il n'y a plus rien à révoquer.
   */
  logout(destination = '/login', revoke = true): void {
    const current = this.session()?.refreshToken;
    const refreshToken = revoke ? current : null;
    if (current) this.send({ type: 'logout', refreshToken: current, sessionId: this.sessionId });
    this.clearSession();
    if (refreshToken) {
      this.http.post<void>(`${this.apiUrl}/logout`, { refreshToken }).pipe(catchError(() => EMPTY)).subscribe();
    }
    void this.router.navigateByUrl(destination);
  }

  private send(message: SessionMessage): void {
    try { this.channel?.postMessage(message); } catch { /* Les autres onglets se renouvelleront seuls. */ }
  }

  /** Seul un onglet de la même session réagit ; il ne rediffuse rien et n'appelle pas le serveur. */
  private receive(message: SessionMessage | null): void {
    const current = this.session()?.refreshToken;
    if (!current || !message) return;
    if (message.type === 'renewed' && message.refreshToken === current && this.validTokens(message.tokens)) {
      this.setSession(message.tokens);
    } else if (message.type === 'logout' && (message.refreshToken === current || (!!message.sessionId && message.sessionId === this.sessionId))) {
      this.clearSession();
      void this.router.navigateByUrl('/login');
    }
  }

  private clearSession(): void {
    this.sessionRevision++;
    this.connection++;
    this.sessionId = null;
    this.refreshRequest = null;
    this.refreshRequestId = null;
    this.refreshRequestRevision = null;
    this.session.set(null);
    this.restoring.set(false);
    try { this.storage?.removeItem(SESSION_KEY); } catch { /* Stockage indisponible : session en mémoire. */ }
    this.context.clear();
  }

  private setSession(tokens: AuthTokens): void {
    this.sessionRevision++;
    this.session.set(tokens);
    this.restoring.set(false);
    try {
      this.storage?.setItem(SESSION_KEY, JSON.stringify({ tokens, sessionId: this.sessionId, refreshUntil: Date.now() + tokens.refreshExpiresIn * 1000 }));
    } catch { /* Stockage indisponible : session en mémoire. */ }
  }

  private validTokens(value: unknown): value is AuthTokens {
    const tokens = value as Partial<AuthTokens> | null | undefined;
    return !!tokens && typeof tokens.accessToken === 'string' && typeof tokens.refreshToken === 'string' && tokens.tokenType === 'Bearer'
      && typeof tokens.expiresIn === 'number' && typeof tokens.refreshExpiresIn === 'number';
  }

  private readSession(): AuthTokens | null {
    try {
      const stored = JSON.parse(this.storage?.getItem(SESSION_KEY) ?? 'null');
      const tokens = stored?.tokens;
      if (stored?.refreshUntil > Date.now() && this.validTokens(tokens)) {
        this.sessionId = typeof stored.sessionId === 'string' ? stored.sessionId : null;
        return tokens;
      }
      this.storage?.removeItem(SESSION_KEY);
    } catch { /* Une session invalide n'accorde aucun accès. */ }
    return null;
  }
}
