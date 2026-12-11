import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OtherPaymentDescriptionComponent } from './other-payment-description.component';
describe('OtherPaymentDescriptionComponent',()=>{
  it('shows a required textarea for Other and hides it for ordinary methods',async()=>{
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection()]});const fixture=TestBed.createComponent(OtherPaymentDescriptionComponent);
    fixture.componentRef.setInput('method','OTHER');fixture.detectChanges();await fixture.whenStable();
    const field=fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;expect(field.required).toBeTrue();expect(field.maxLength).toBe(500);
    field.value='Chèque banque';field.dispatchEvent(new Event('input'));fixture.detectChanges();expect(fixture.componentInstance.description()).toBe('Chèque banque');
    fixture.componentRef.setInput('method','CASH');fixture.detectChanges();expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });
});
