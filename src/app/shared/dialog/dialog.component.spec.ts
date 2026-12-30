import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

describe('DialogComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [DialogComponent], providers: [provideZonelessChangeDetection()] }));
  it('ouvre une fenêtre native et permet à l’appelant de contrôler sa fermeture', async () => {
    const fixture = TestBed.createComponent(DialogComponent); fixture.componentRef.setInput('title', 'Ajouter un élève'); fixture.detectChanges(); await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement; let dismissed = 0; fixture.componentInstance.dismiss.subscribe(() => dismissed++);
    expect(dialog.open).toBeTrue(); expect(dialog.querySelector('h2')?.id).toBe(dialog.getAttribute('aria-labelledby')!);
    const event = new Event('cancel', { cancelable: true }); dialog.dispatchEvent(event); expect(event.defaultPrevented).toBeTrue(); expect(dismissed).toBe(1);
    fixture.componentRef.setInput('busy', true); fixture.detectChanges(); dialog.dispatchEvent(new Event('cancel', { cancelable: true })); expect(dismissed).toBe(1);
    fixture.destroy(); expect(dialog.open).toBeFalse();
  });
  it('se ferme par une icône nommée, bloquée pendant une opération', () => {
    const fixture = TestBed.createComponent(DialogComponent); fixture.componentRef.setInput('title', 'Ajouter un élève'); fixture.detectChanges();
    const close = fixture.nativeElement.querySelector('button[aria-label="Fermer la fenêtre"]') as HTMLButtonElement; let dismissed = 0; fixture.componentInstance.dismiss.subscribe(() => dismissed++);
    expect(close.textContent?.trim()).toBe(''); expect(close.querySelector('svg')).not.toBeNull();
    close.click(); expect(dismissed).toBe(1);
    fixture.componentRef.setInput('busy', true); fixture.detectChanges(); expect(close.disabled).toBeTrue();
  });
  it('n’affiche pas son titre en infobulle sur toute la fenêtre', () => {
    @Component({ imports: [DialogComponent], template: '<app-dialog title="Ajouter un élève" />' }) class HostComponent {}
    const fixture = TestBed.createComponent(HostComponent); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-dialog').hasAttribute('title')).toBeFalse();
    expect(fixture.nativeElement.querySelector('h2').textContent).toBe('Ajouter un élève');
  });
});
