import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EstablishmentTypePickerComponent } from './establishment-type-picker.component';

describe('EstablishmentTypePickerComponent', () => {
  let fixture: ComponentFixture<EstablishmentTypePickerComponent>;
  let component: EstablishmentTypePickerComponent;

  const box = (value: string) =>
    fixture.nativeElement.querySelector(`input[value="${value}"]`) as HTMLInputElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EstablishmentTypePickerComponent], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(EstablishmentTypePickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('propose les huit cycles des deux sous-systèmes', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelectorAll('input[type="checkbox"]').length).toBe(8);
    expect(text).toContain('Sous-système francophone');
    expect(text).toContain('Sous-système anglophone');
  });

  it('cumule les cycles cochés dans l’ordre du contrat, quel que soit l’ordre des clics', () => {
    box('LYCEE').click();
    box('MATERNELLE').click();
    box('SECONDARY').click();
    expect(component.value()).toEqual(['MATERNELLE', 'LYCEE', 'SECONDARY']);
  });

  it('retire un cycle décoché', () => {
    fixture.componentRef.setInput('value', ['PRIMAIRE', 'COLLEGE']);
    fixture.detectChanges();
    expect(box('COLLEGE').checked).toBeTrue();
    box('COLLEGE').click();
    expect(component.value()).toEqual(['PRIMAIRE']);
  });

  it('signale l’absence de cycle uniquement quand le parent le demande', () => {
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    fixture.componentRef.setInput('showError', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('au moins un cycle');
  });

  it('désactive toutes les cases pendant un envoi', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBeTrue();
  });
});
