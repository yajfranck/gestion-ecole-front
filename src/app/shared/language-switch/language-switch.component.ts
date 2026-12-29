import { ChangeDetectionStrategy, Component, inject, InjectionToken } from '@angular/core';
import { chooseLanguage, Language, LANGUAGE } from '../../i18n/language';
import { PendingChangesService } from '../pending-changes.service';

/** Langue affichée et changement de langue, remplaçables dans les tests : le vrai changement recharge la page. */
export const LANGUAGE_CONTROL = new InjectionToken<{ current: Language; choose: (language: Language) => void }>('LANGUAGE_CONTROL', {
  providedIn: 'root',
  factory: () => ({ current: LANGUAGE, choose: chooseLanguage })
});

/** Choix de la langue de l'interface ; la langue active est mise en évidence. */
@Component({
  selector: 'app-language-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './language-switch.component.html'
})
export class LanguageSwitchComponent {
  private readonly pending = inject(PendingChangesService);
  private readonly control = inject(LANGUAGE_CONTROL);
  protected readonly current = this.control.current;
  /** Chaque nom reste écrit dans sa propre langue. */
  protected readonly languages: readonly { code: Language; name: string }[] = [{ code: 'fr', name: 'Français' }, { code: 'en', name: 'English' }];

  protected choose(language: Language): void {
    if (language === this.current) return;
    const apply = () => this.control.choose(language);
    if (this.pending.confirmLeave(apply)) apply();
  }
}
