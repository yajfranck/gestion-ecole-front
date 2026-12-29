import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PendingChangesService } from '../pending-changes.service';
import { LANGUAGE_CONTROL, LanguageSwitchComponent } from './language-switch.component';

describe('LanguageSwitchComponent', () => {
  function setup(confirmed = true) {
    const choose = jasmine.createSpy('choose');
    const pending = { confirmLeave: jasmine.createSpy('confirmLeave').and.returnValue(confirmed) };
    TestBed.configureTestingModule({
      imports: [LanguageSwitchComponent],
      providers: [provideZonelessChangeDetection(), { provide: LANGUAGE_CONTROL, useValue: { current: 'fr', choose } }, { provide: PendingChangesService, useValue: pending }]
    });
    const fixture = TestBed.createComponent(LanguageSwitchComponent);
    fixture.detectChanges();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    return { choose, pending, buttons };
  }

  it('montre les deux langues et signale celle en cours', () => {
    const { buttons } = setup();
    expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual(['Français', 'English']);
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  });

  it('change de langue, sauf si elle est déjà active', () => {
    const { choose, buttons } = setup();
    buttons[0].click();
    expect(choose).not.toHaveBeenCalled();
    buttons[1].click();
    expect(choose).toHaveBeenCalledOnceWith('en');
  });

  it('attend la confirmation si une saisie est en cours', () => {
    const { choose, pending, buttons } = setup(false);
    buttons[1].click();
    expect(choose).not.toHaveBeenCalled();
    pending.confirmLeave.calls.mostRecent().args[0]();
    expect(choose).toHaveBeenCalledOnceWith('en');
  });
});
