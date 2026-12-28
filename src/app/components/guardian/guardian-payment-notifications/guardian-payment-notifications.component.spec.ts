import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { GuardianPaymentNotificationsComponent } from './guardian-payment-notifications.component';

describe('GuardianPaymentNotificationsComponent', () => {
  const api = jasmine.createSpyObj('PaymentScheduleService', ['guardianNotifications']);
  const alert = (id: string, studentId = 'child') => ({ id, studentId, kind: 'OVERDUE', message: `Solde ${id}`, createdAt: '2026-12-01' });
  const page = (start: number, count = 20) => Array.from({ length: count }, (_, index) => alert(`n${start + index}`));
  const failure = () => throwError(() => new HttpErrorResponse({ status: 500 }));
  beforeEach(() => api.guardianNotifications.calls.reset());

  async function create() {
    TestBed.configureTestingModule({ imports: [GuardianPaymentNotificationsComponent], providers: [provideZonelessChangeDetection(), { provide: PaymentScheduleService, useValue: api }] });
    const fixture = TestBed.createComponent(GuardianPaymentNotificationsComponent);
    fixture.componentRef.setInput('children', [{ id: 'child', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Exemple' }]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, click: async (text: string) => { [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!.click(); await fixture.whenStable(); } };
  }

  it('affiche les alertes des seuls enfants présents dans le dossier du parent', async () => {
    api.guardianNotifications.and.returnValue(of([alert('50 XAF'), alert('étranger', 'foreign')]));
    const { root } = await create();
    expect(root.textContent).toContain('Ada Exemple');
    expect(root.textContent).toContain('50 XAF');
    expect(root.textContent).not.toContain('étranger');
    expect(root.textContent).not.toContain('Afficher plus');
  });

  it('distingue le chargement de la liste vide', async () => {
    const response = new Subject<never[]>();
    api.guardianNotifications.and.returnValue(response);
    const { fixture, root } = await create();
    expect(root.textContent).toContain('Chargement des rappels');
    expect(root.textContent).not.toContain('Aucun rappel');
    response.next([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('Aucun rappel');
    expect(root.textContent).not.toContain('Chargement');
  });

  it('n’annonce jamais une liste vide en cas d’erreur', async () => {
    api.guardianNotifications.and.returnValue(failure());
    const { root, click } = await create();
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(root.textContent).not.toContain('Aucun rappel');
    api.guardianNotifications.and.returnValue(of([]));
    await click('Réessayer');
    expect(root.textContent).toContain('Aucun rappel');
  });

  it('ajoute les pages suivantes sans doublon et garde la liste après une erreur', async () => {
    api.guardianNotifications.and.returnValue(of(page(0)));
    const { root, click } = await create();
    api.guardianNotifications.and.returnValue(failure());
    await click('Afficher plus');
    expect(root.querySelectorAll('li').length).toBe(20);
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    api.guardianNotifications.and.returnValue(of(page(19, 5)));
    await click('Réessayer');
    expect(root.querySelectorAll('li').length).toBe(24);
    expect(root.textContent).not.toContain('Afficher plus');
    expect(api.guardianNotifications.calls.allArgs()).toEqual([[0, 20], [1, 20], [1, 20]]);
  });
});
