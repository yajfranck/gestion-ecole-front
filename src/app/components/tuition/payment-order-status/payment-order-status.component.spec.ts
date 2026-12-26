import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PaymentOrderStatusComponent } from './payment-order-status.component';

describe('PaymentOrderStatusComponent', () => {
  it('shows a lock, prerequisite reason and outstanding amount', () => {
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection()]});
    const fixture = TestBed.createComponent(PaymentOrderStatusComponent);
    fixture.componentRef.setInput('eligibility', {enabled:true, mode:'DUE_INSTALLMENTS', priority:2, blocked:true,
      blockingFees:[{chargeId:'1', name:'Inscription', remainingDue:25, currency:'XAF'}]}); fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('🔒'); expect(text).toContain('échéances exigibles'); expect(text).toContain('Inscription'); expect(text).toMatch(/25\sFCFA/);
    fixture.componentRef.setInput('eligibility', {enabled:false,blocked:false}); fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
