export interface PhoneAccess {
  /** Numéro international qui ouvre la connexion, ou `null`. */
  phone: string | null;
  /** Faux si le service SMS n'est pas configuré ou si le compte a d'autres rôles que parent. */
  available: boolean;
  /** Compte ouvert par l'école sans e-mail : il n'a pas de mot de passe. */
  passwordless: boolean;
}
