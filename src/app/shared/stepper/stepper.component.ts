import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface StepperStep {
  label: string;
  shortLabel?: string;
  disabled?: boolean;
}

@Component({
  selector: 'app-stepper',
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StepperComponent {
  readonly steps = input.required<StepperStep[]>();
  readonly current = input.required<number>();
  readonly label = input('Progression');
  readonly selected = output<number>();
}
