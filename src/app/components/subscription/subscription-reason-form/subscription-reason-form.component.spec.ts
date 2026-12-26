import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SubscriptionReasonFormComponent } from './subscription-reason-form.component';

describe('SubscriptionReasonFormComponent', () => {
  it('exige un motif et bloque un second envoi', async () => {
    TestBed.configureTestingModule({ imports: [SubscriptionReasonFormComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(SubscriptionReasonFormComponent);
    fixture.componentRef.setInput('explanation', 'L’école passera en lecture seule.');
    fixture.componentRef.setInput('action', 'Suspendre');
    const confirmed = jasmine.createSpy('confirmed');
    fixture.componentInstance.confirmed.subscribe(confirmed);
    await fixture.whenStable();
    fixture.componentInstance['reason'].set('   '); fixture.componentInstance['submit']();
    expect(confirmed).not.toHaveBeenCalled();
    fixture.componentInstance['reason'].set(' Impayé '); fixture.componentInstance['submit']();
    fixture.componentRef.setInput('busy', true); fixture.componentInstance['submit']();
    expect(confirmed).toHaveBeenCalledOnceWith('Impayé');
  });
});
