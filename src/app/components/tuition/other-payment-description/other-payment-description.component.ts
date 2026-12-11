import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({selector:'app-other-payment-description',imports:[FormsModule],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./other-payment-description.component.html',styleUrl:'./other-payment-description.component.css'})
export class OtherPaymentDescriptionComponent {
  readonly method=input.required<string>();readonly disabled=input(false);readonly description=model('');
}
