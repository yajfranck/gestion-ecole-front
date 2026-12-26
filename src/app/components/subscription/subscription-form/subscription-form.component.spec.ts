import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { EstablishmentService } from '../../../service/establishment-service/establishment.service';
import { LicenseService } from '../../../service/license-service/license.service';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionFormComponent } from './subscription-form.component';

describe('SubscriptionFormComponent', () => {
  const api = jasmine.createSpyObj('SubscriptionService', ['create']);
  async function create() {
    api.create.calls.reset();
    api.create.and.returnValue(of(subscriptionFixture()));
    TestBed.configureTestingModule({ imports: [SubscriptionFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], ['can_subscription_create'], true), { provide: SubscriptionService, useValue: api },
      { provide: EstablishmentService, useValue: { getAccessible: () => of([{ id: 'school', name: 'École', code: 'E1', enabled: true }, { id: 'closed', enabled: false }]) } },
      { provide: LicenseService, useValue: { offers: () => of([{ id: 'offer', name: 'Essentiel', enabled: true }, { id: 'old', enabled: false }]) } }] });
    const fixture = TestBed.createComponent(SubscriptionFormComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    Object.assign(component, { establishmentId: 'school', offerId: 'offer', price: 50000, startsOn: '2027-01-01', graceDays: 0, paymentTermDays: 15 });
    return component;
  }

  it('n’envoie ni essai ni limite lorsque les champs sont vides', async () => {
    const component = await create();
    expect(component['establishments']().length).toBe(1);
    expect(component['offers']().length).toBe(1);
    component['save']();
    expect(api.create).toHaveBeenCalledOnceWith('school', { offerId: 'offer', price: 50000, currency: 'XAF', billingPeriod: 'MONTHLY', startsOn: '2027-01-01', graceDays: 0, paymentTermDays: 15 });
  });

  it('exige les délais contractuels et des limites entières', async () => {
    const component = await create();
    component['graceDays'] = null; component['save']();
    expect(component['error']()).toContain('délais');
    component['graceDays'] = 5; component['maxStaff'] = 0; component['save']();
    expect(component['error']()).toContain('illimité');
    component['maxStaff'] = null; component['trialEndsOn'] = '2026-12-01'; component['save']();
    expect(component['error']()).toContain('essai');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('explique qu’un abonnement est déjà en cours', async () => {
    const component = await create();
    api.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'SUBSCRIPTION_ALREADY_EXISTS' } })));
    component['save']();
    expect(component['error']()).toContain('déjà un abonnement');
    expect(component['saving']()).toBeFalse();
  });
});
