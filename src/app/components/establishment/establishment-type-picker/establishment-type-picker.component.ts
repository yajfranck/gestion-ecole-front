import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { EstablishmentType } from '../../../models/establishment/establishment.model';
import { ESTABLISHMENT_TYPE_GROUPS, normalizeEstablishmentTypes } from '../../../shared/establishment-type';

let nextId = 0;

/** Sélection multiple des cycles scolaires d'un établissement, groupés par sous-système. */
@Component({
  selector: 'app-establishment-type-picker',
  templateUrl: './establishment-type-picker.component.html',
  styleUrl: './establishment-type-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EstablishmentTypePickerComponent {
  readonly value = model<EstablishmentType[]>([]);
  readonly disabled = input(false);
  /** Affiche l'erreur « au moins un cycle » quand le parent a tenté de valider. */
  readonly showError = input(false);
  readonly showSeedHint = input(false);

  protected readonly groups = ESTABLISHMENT_TYPE_GROUPS;
  protected readonly id = `establishment-types-${nextId++}`;

  protected isChecked(type: EstablishmentType): boolean {
    return this.value().includes(type);
  }

  protected toggle(type: EstablishmentType, checked: boolean): void {
    // Un établissement est collège (privé) ou lycée (public), jamais les deux : cocher l'un décoche l'autre.
    const excluded = !checked ? null : type === 'COLLEGE' ? 'LYCEE' : type === 'LYCEE' ? 'COLLEGE' : null;
    const current = this.value().filter((item) => item !== type && item !== excluded);
    this.value.set(normalizeEstablishmentTypes(checked ? [...current, type] : current));
  }
}
