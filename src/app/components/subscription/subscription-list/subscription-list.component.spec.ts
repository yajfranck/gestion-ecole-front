import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionListComponent } from './subscription-list.component';

describe('SubscriptionListComponent', () => {
  const api = jasmine.createSpyObj('SubscriptionService', ['list', 'invoices', 'events']);
  async function create(platform: string[] = [], permissions: string[] = []) {
    api.list.calls.reset();
    api.list.and.returnValue(of(pageOf([subscriptionFixture({ balanceDue: 25000 })])));
    api.invoices.and.returnValue(of([]));
    api.events.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [SubscriptionListComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions, [], platform, true), { provide: SubscriptionService, useValue: api }] });
    const fixture = TestBed.createComponent(SubscriptionListComponent);
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('affiche les montants en FCFA et filtre par état', async () => {
    const { component, root } = await create();
    expect(root.textContent!.replace(/\s/g, ' ')).toContain('25 000 FCFA');
    component['filter']('PAST_DUE');
    expect(api.list).toHaveBeenCalledWith('PAST_DUE', 0);
  });

  it('actualise l’abonnement ouvert, en retirant un filtre qui l’exclut', async () => {
    const { component } = await create();
    component['filter']('PAST_DUE');
    component['selected'].set(subscriptionFixture({ status: 'PAST_DUE' }));
    api.list.and.callFake((status: string) => of(pageOf(status ? [] : [subscriptionFixture({ status: 'ACTIVE' })])));
    component['onChanged']();
    expect(component['status']()).toBe('');
    expect(component['selected']()?.status).toBe('ACTIVE');
  });

  it('ouvre l’abonnement depuis le menu de sa ligne', async () => {
    const { component, root } = await create();
    root.querySelector<HTMLButtonElement>('tbody [role="menu"] button')!.click();
    expect(component['selected']()?.id).toBe(subscriptionFixture().id);
  });

  it('réserve la création aux droits nécessaires', async () => {
    expect((await create(['can_subscription_create'])).root.textContent).not.toContain('Nouvel abonnement');
    TestBed.resetTestingModule();
    expect((await create(['can_subscription_create'], ['can_establishment_read', 'can_license_offer_read'])).root.textContent).toContain('Nouvel abonnement');
  });

  it('affiche l’état vide et l’erreur', async () => {
    const { fixture, component, root } = await create();
    api.list.and.returnValue(of(pageOf([]))); component['load'](); await fixture.whenStable();
    expect(root.textContent).toContain('Aucun abonnement pour le moment');
    api.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 }))); component['load'](); await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
  });
});
