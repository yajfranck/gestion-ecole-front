import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StepperComponent } from './stepper.component';

describe('StepperComponent', () => {
  function create(current: number) {
    TestBed.configureTestingModule({ imports: [StepperComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(StepperComponent);
    fixture.componentRef.setInput('steps', [{ label: 'Identité' }, { label: 'Montant' }, { label: 'Portée', disabled: true }]);
    fixture.componentRef.setInput('current', current);
    fixture.detectChanges();
    return fixture;
  }

  it('marque l’étape courante, coche les étapes passées et désactive les étapes inaccessibles', () => {
    const root = create(2).nativeElement as HTMLElement;
    const buttons = Array.from(root.querySelectorAll('button'));
    expect(buttons[1].getAttribute('aria-current')).toBe('step');
    expect(buttons[0].getAttribute('aria-current')).toBeNull();
    expect(buttons[0].textContent).toContain('✓');
    expect(buttons[2].disabled).toBeTrue();
  });

  it('émet le numéro d’étape cliqué', () => {
    const fixture = create(1);
    const selected: number[] = [];
    fixture.componentInstance.selected.subscribe(value => selected.push(value));
    (fixture.nativeElement as HTMLElement).querySelectorAll('button')[1].click();
    expect(selected).toEqual([2]);
  });
});
