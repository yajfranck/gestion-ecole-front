import { Component, input, output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { establishmentCode } from '../../../shared/establishment-code';
import { EstablishmentType, OnboardEstablishmentRequest } from '../../../models/establishment/establishment.model';
import { EstablishmentTypePickerComponent } from '../establishment-type-picker/establishment-type-picker.component';

@Component({
  selector: 'app-establishment-form',
  imports: [FormsModule, EstablishmentTypePickerComponent],
  templateUrl: './establishment-form.component.html',
  styleUrl: './establishment-form.component.css'
})
export class EstablishmentFormComponent {
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<OnboardEstablishmentRequest>();
  readonly cancelled = output<void>();

  protected code = '';
  protected name = '';
  protected types: EstablishmentType[] = [];
  protected administratorFirstName = '';
  protected administratorLastName = '';
  protected administratorEmail = '';

  /** Le code suit le nom tant qu'il n'a pas été saisi à la main ; l'effacer rétablit le suivi. */
  protected onName(name: string): void {
    const follows = !this.code || this.code === establishmentCode(this.name);
    this.name = name;
    if (follows) this.code = establishmentCode(name);
  }

  protected onCode(code: string): void {
    this.code = code.toLocaleUpperCase('fr');
  }

  protected submit(form: NgForm): void {
    if (form.invalid || !this.types.length || this.busy()) return;
    this.submitted.emit({
      code: this.code.trim(),
      name: this.name.trim(),
      types: [...this.types],
      administrator: {
        firstName: this.administratorFirstName.trim(),
        lastName: this.administratorLastName.trim(),
        email: this.administratorEmail.trim()
      }
    });
  }
}
