import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-option-card',
  templateUrl: './option-card.component.html',
  styleUrl: './option-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OptionCardComponent {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly selected = input(false);
  readonly disabled = input(false);
  readonly chosen = output<void>();
}
