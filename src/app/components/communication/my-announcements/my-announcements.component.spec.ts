import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService, type PendingNotification } from '../../../service/notification-service/notification.service';
import { receivedAnnouncementFixture } from '../../../testing/communication-fixture';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { pageOf } from '../../../testing/page-fixture';
import { MyAnnouncementsComponent } from './my-announcements.component';

describe('MyAnnouncementsComponent', () => {
  const api = jasmine.createSpyObj('AnnouncementService', ['received', 'markRead']);
  const notifications = { pending: signal<PendingNotification[]>([]), refresh: jasmine.createSpy('refresh') };
  const summary = { refresh: jasmine.createSpy('refresh') };
  const payments = jasmine.createSpyObj('PaymentScheduleService', ['notifications', 'guardianNotifications']);
  const ALERT = { id: 'n1', studentId: 's1', studentName: 'Ada Exemple', kind: 'OVERDUE', message: 'Scolarité · Tranche 1', createdAt: '2026-12-01T08:00:00Z' };
  let granted: string[] = [];
  beforeEach(() => { granted = []; payments.notifications.calls.reset(); notifications.refresh.calls.reset(); });
  async function create(items = [receivedAnnouncementFixture(), receivedAnnouncementFixture({ id: 'a2', title: 'Déjà lue', read: true })]) {
    for (const spy of [api.received, api.markRead, summary.refresh]) spy.calls.reset();
    api.received.and.returnValue(of(pageOf(items)));
    api.markRead.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [MyAnnouncementsComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: NotificationService, useValue: notifications }, { provide: PaymentScheduleService, useValue: payments },
      { provide: WorkspaceAccessService, useValue: { establishmentPermissions: () => ({ school: granted }), has: (code: string) => granted.includes(code), hasPermission: (code: string) => granted.includes(code) } }, { provide: AnnouncementService, useValue: api }, { provide: CommunicationSummaryService, useValue: summary }] });
    const fixture = TestBed.createComponent(MyAnnouncementsComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, items: () => [...root.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')] };
  }

  it('affiche les messages et demandes à traiter avec leur lien', async () => {
    const { fixture, root } = await create();
    expect(root.querySelector('a')).toBeNull();
    notifications.pending.set([{ id: 'messages', text: 'Vous avez 2 messages non lus.', badge: 'Non lue', link: ['/parent/messages'] }]); await fixture.whenStable();
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/parent/messages');
    expect(root.querySelector('a')?.textContent).toContain('Vous avez 2 messages non lus.');
    expect(notifications.refresh).toHaveBeenCalledTimes(1);
    fixture.componentInstance['refresh']();
    expect(notifications.refresh).toHaveBeenCalledTimes(2);
    notifications.pending.set([]);
  });

  it('réunit annonces, alertes de paiement et messages affichés dans une seule liste, par date', async () => {
    granted = ['can_payment_schedule_read', 'can_guardian_read_children'];
    payments.notifications.and.returnValue(of([ALERT])); payments.guardianNotifications.and.returnValue(of([ALERT]));
    const { fixture, root } = await create([receivedAnnouncementFixture({ publishedAt: '2026-12-02T08:00:00Z' }), receivedAnnouncementFixture({ id: 'a2', title: 'Ancienne', publishedAt: '2026-11-02T08:00:00Z' })]);
    const toast = TestBed.inject(ToastService);
    toast.dismiss(toast.success('Le frais a été créé.')); await fixture.whenStable();
    expect(payments.notifications).toHaveBeenCalledOnceWith('school', 0, 10);
    expect(root.querySelectorAll('ul').length).toBe(1);
    const rows = [...root.querySelectorAll('li')].map(row => row.textContent!);
    expect(rows.length).toBe(4);
    ['Le frais a été créé.', 'Réunion', 'Ada Exemple', 'Ancienne'].forEach((text, index) => expect(rows[index]).toContain(text));
    expect(rows[2]).toContain('En retard');
  });

  it('retient les éléments plus anciens qu’une page non chargée, puis les affiche dans l’ordre', async () => {
    granted = ['can_payment_schedule_read'];
    payments.notifications.and.returnValue(of([ALERT]));
    const { fixture, root } = await create();
    api.received.and.returnValues(of(pageOf([receivedAnnouncementFixture({ id: 'a1', title: 'Récente', publishedAt: '2026-12-09T08:00:00Z' })], 0, false)),
      of(pageOf([receivedAnnouncementFixture({ id: 'a2', title: 'Suivante', publishedAt: '2026-12-05T08:00:00Z' })], 1)));
    fixture.componentInstance['refresh'](); await fixture.whenStable();
    expect(root.textContent).toContain('Récente'); expect(root.textContent).not.toContain('Ada Exemple');
    fixture.componentInstance['more'](); await fixture.whenStable();
    expect([...root.querySelectorAll('li')].map(row => /Récente|Suivante|Ada/.exec(row.textContent!)?.[0])).toEqual(['Récente', 'Suivante', 'Ada']);
  });

  it('garde les autres notifications quand une origine échoue, et la recharge seule', async () => {
    granted = ['can_payment_schedule_read'];
    payments.notifications.and.returnValue(throwError(() => new Error('réseau')));
    const { fixture, root } = await create();
    expect(root.textContent).toContain('Réunion');
    payments.notifications.and.returnValue(of([ALERT]));
    root.querySelector<HTMLButtonElement>('[role="alert"] button')!.click(); await fixture.whenStable();
    expect(root.textContent).toContain('Ada Exemple');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(api.received).toHaveBeenCalledTimes(1);
  });

  it('marque l’annonce ouverte comme lue une seule fois', async () => {
    const { fixture, items } = await create();
    items()[0].click(); await fixture.whenStable();
    expect(items()[0].getAttribute('aria-expanded')).toBe('true');
    expect(items()[0].textContent).not.toContain('Non lue');
    items()[0].click(); items()[0].click(); items()[1].click();
    expect(api.markRead).toHaveBeenCalledOnceWith('a1');
    expect(summary.refresh).toHaveBeenCalledTimes(1);
  });

  it('garde l’annonce non lue si le serveur refuse', async () => {
    const { fixture, items } = await create();
    api.markRead.and.returnValue(throwError(() => new Error('réseau')));
    items()[0].click(); await fixture.whenStable();
    expect(items()[0].textContent).toContain('Non lue');
    expect(summary.refresh).not.toHaveBeenCalled();
  });

  it('filtre les annonces non lues et affiche l’état vide', async () => {
    const { fixture, root } = await create([]);
    expect(root.textContent).toContain('Aucune notification reçue');
    fixture.componentInstance['unreadOnly'].set(true); await fixture.whenStable();
    expect(api.received).toHaveBeenCalledWith(true, 0);
    expect(root.textContent).toContain('Toutes vos notifications sont lues');
  });
});
