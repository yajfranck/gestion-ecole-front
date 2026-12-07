import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OptionCardComponent } from './option-card.component';

describe('OptionCardComponent', () => {
  function create(selected: boolean) {
    TestBed.configureTestingModule({ imports: [OptionCardComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(OptionCardComponent);
    fixture.componentRef.setInput('title', 'Toute l’année');
    fixture.componentRef.setInput('description', 'Tous les inscrits');
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
    return fixture;
  }

  it('expose l’état sélectionné comme un bouton radio', () => {
    const button = (create(true).nativeElement as HTMLElement).querySelector('button')!;
    expect(button.getAttribute('role')).toBe('radio');
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(button.textContent).toContain('Tous les inscrits');
  });

  it('émet au clic', () => {
    const fixture = create(false);
    let count = 0;
    fixture.componentInstance.chosen.subscribe(() => count++);
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(count).toBe(1);
  });
});
