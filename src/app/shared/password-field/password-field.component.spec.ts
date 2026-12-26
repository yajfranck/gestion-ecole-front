import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { PasswordFieldComponent } from './password-field.component';

@Component({
  imports: [FormsModule, PasswordFieldComponent],
  template: `<form (ngSubmit)="submitted = true"><label for="secret">Mot de passe</label>
    <app-password-field><input class="form-control" id="secret" name="secret" type="password" [(ngModel)]="value"></app-password-field></form>`
})
class HostComponent { value = ''; submitted = false; }

describe('PasswordFieldComponent', () => {
  it('affiche puis masque la saisie sans la perdre ni envoyer le formulaire', async () => {
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input')!;
    const button = root.querySelector('button')!;
    input.value = 'valeur-de-test';
    input.dispatchEvent(new Event('input'));

    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-label')).toBe('Afficher le mot de passe');

    button.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-label')).toBe('Masquer le mot de passe');

    button.click();
    await fixture.whenStable();
    expect(input.type).toBe('password');
    expect(input.value).toBe('valeur-de-test');
    expect(fixture.componentInstance.value).toBe('valeur-de-test');
    expect(fixture.componentInstance.submitted).toBeFalse();
  });

  it('ne change pas le nom accessible du champ', async () => {
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const label = (fixture.nativeElement as HTMLElement).querySelector('label')!;
    expect(label.textContent).toBe('Mot de passe');
    expect(label.control?.id).toBe('secret');
  });
});
