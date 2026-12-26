import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, throwError } from 'rxjs';
import { Subscription } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionQuotaFormComponent } from './subscription-quota-form.component';

describe('SubscriptionQuotaFormComponent', () => {
  const api = jasmine.createSpyObj('SubscriptionService', ['updateQuotas']);
  async function create(permissions = ['can_subscription_update']) {
    api.updateQuotas.calls.reset();
    TestBed.configureTestingModule({ imports: [SubscriptionQuotaFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], permissions, true), { provide: SubscriptionService, useValue: api }] });
    const fixture = TestBed.createComponent(SubscriptionQuotaFormComponent);
    fixture.componentRef.setInput('subscription', subscriptionFixture());
    const saved = jasmine.createSpy('saved');
    fixture.componentInstance.saved.subscribe(saved);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const type = async (index: number, value: string) => {
      const field = root.querySelectorAll('input')[index];
      field.value = value; field.dispatchEvent(new Event('input')); await fixture.whenStable();
    };
    return { component: fixture.componentInstance, root, saved, type };
  }

  it('reprend les limites et envoie les trois valeurs une seule fois, vide pour illimité', async () => {
    const { component, root, saved, type } = await create();
    expect([...root.querySelectorAll('input')].map(field => field.value)).toEqual(['100', '', '1']);
    const response = new Subject<Subscription>();
    api.updateQuotas.and.returnValue(response);
    await type(0, ''); await type(1, '0');
    component['save'](); component['save']();
    expect(api.updateQuotas).toHaveBeenCalledOnceWith('sub', { maxActiveStudents: null, maxStaff: 0, maxCampuses: 1 });
    response.next(subscriptionFixture());
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('avertit sous l’usage actuel sans bloquer, mais refuse une valeur invalide', async () => {
    const { component, root, type } = await create();
    expect(root.textContent).not.toContain('inférieure à l’usage');
    await type(0, '39');
    expect(root.textContent).toContain('inférieure à l’usage');
    await type(0, '-1');
    component['save']();
    await type(0, '1.5');
    component['save']();
    expect(component['error']()).toContain('nombre entier');
    expect(api.updateQuotas).not.toHaveBeenCalled();
  });

  it('explique un abonnement terminé et respecte la permission', async () => {
    const { component, saved } = await create();
    api.updateQuotas.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'SUBSCRIPTION_STATE_CONFLICT' } })));
    component['save']();
    expect(component['error']()).toContain('ne permet plus cette opération');
    expect(saved).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    (await create([])).component['save']();
    expect(api.updateQuotas).not.toHaveBeenCalled();
  });
});
