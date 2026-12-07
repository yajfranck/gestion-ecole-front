import { Component, input, output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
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
  protected administratorEmployeeNumber = '';
  protected administratorFirstName = '';
  protected administratorLastName = '';
  protected administratorEmail = '';

  protected submit(form: NgForm): void {
    if (form.invalid || !this.types.length || this.busy()) return;
    this.submitted.emit({
      code: this.code.trim(),
      name: this.name.trim(),
      types: [...this.types],
      administrator: {
        employeeNumber: this.administratorEmployeeNumber.trim(),
        firstName: this.administratorFirstName.trim(),
        lastName: this.administratorLastName.trim(),
        email: this.administratorEmail.trim()
      }
    });
  }
}
