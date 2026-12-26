import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DeferralApprovalComponent } from './deferral-approval.component';

describe('DeferralApprovalComponent', () => {
  function create(allowed: boolean, required = true) {
    TestBed.configureTestingModule({ imports: [DeferralApprovalComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(DeferralApprovalComponent);
    fixture.componentRef.setInput('allowed', allowed);
    fixture.componentRef.setInput('required', required);
    fixture.detectChanges();
    return fixture;
  }

  it('transmet le motif saisi par une personne habilitée', () => {
    const fixture = create(true);
    const field = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(field.maxLength).toBe(1000);
    field.value = 'Accord de la direction';
    field.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.reason()).toBe('Accord de la direction');
  });

  it('explique le refus sans proposer de champ à un compte non habilité', () => {
    const fixture = create(false);
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('personne habilitée');
  });

  it('reste silencieux lorsque le motif est facultatif et le compte non habilité', () => {
    expect(create(false, false).nativeElement.textContent.trim()).toBe('');
  });
});
