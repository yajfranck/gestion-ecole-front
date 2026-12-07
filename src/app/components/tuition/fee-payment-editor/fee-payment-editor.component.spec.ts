import { provideZonelessChangeDetection } from '@angular/core';
import { NgModel } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { newFeePayment } from '../../../shared/fee-payment';
import { FeePaymentEditorComponent } from './fee-payment-editor.component';

describe('FeePaymentEditorComponent', () => {
  async function create() {
    TestBed.configureTestingModule({ imports: [FeePaymentEditorComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(FeePaymentEditorComponent);
    fixture.componentRef.setInput('draft', newFeePayment());
    fixture.componentRef.setInput('amount', 100);
    fixture.componentRef.setInput('startsOn', '2026-09-01');
    fixture.componentRef.setInput('endsOn', '2027-06-30');
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('adapte les champs et les indications obligatoires au règlement choisi', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const field = (name: string): HTMLInputElement => fixture.debugElement.queryAll(By.directive(NgModel)).find(element => element.injector.get(NgModel).name === name)!.nativeElement;
    expect(fixture.nativeElement.querySelector('[name="paymentDueDate"]').required).toBeTrue();
    component['setMode']('INSTALLMENTS');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[name="paymentDueDate"]')).toBeNull();
    expect(field('paymentValue1').required).toBeTrue();
    expect(field('paymentValue1').closest('label')!.querySelector('.is-required')).not.toBeNull();
    component['setMode']('PERIODIC');
    component['set']('periodicity', 'CUSTOM');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('paymentValue1').required).toBeFalse();
    component['updateItem'](1, 'value', 50);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('paymentValue2').required).toBeTrue();
    expect(fixture.nativeElement.querySelector('[name="paymentStart"]').required).toBeTrue();
    component['set']('depositRequired', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[name="paymentDeposit"]').required).toBeTrue();
  });

  it('désactive les modes nécessitant un droit de configuration absent', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('canConfigure', false);
    fixture.detectChanges();
    fixture.componentInstance['setMode']('INSTALLMENTS');
    expect(fixture.componentInstance.draft().mode).toBe('FULL');
    const option = fixture.nativeElement.querySelector('option[value="INSTALLMENTS"]') as HTMLOptionElement;
    expect(option.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('[name="paymentDeposit"]')).toBeNull();
  });
});
