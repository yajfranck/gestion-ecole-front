export type Language = 'fr' | 'en';

const KEY = 'gestion-ecole.language';

function stored(): Language {
  try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'fr'; } catch { return 'fr'; }
}

/** Langue de cet appareil, fixée au chargement de la page. Français tant que l'utilisateur n'a rien choisi. */
export const LANGUAGE: Language = stored();
/** Locale des nombres et des dates mis en forme avec `Intl`. */
export const INTL_LOCALE = LANGUAGE === 'en' ? 'en-GB' : 'fr-FR';

/** Recharge la page : formats, textes déjà affichés et titres changent ensemble. */
export function chooseLanguage(language: Language): void {
  try { localStorage.setItem(KEY, language); } catch { return; }
  window.location.reload();
}
