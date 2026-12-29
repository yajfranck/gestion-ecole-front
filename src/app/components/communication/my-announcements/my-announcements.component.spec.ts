import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService, type PendingNotification } from '../../../service/notification-service/notification.service';
import { receivedAnnouncementFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { MyAnnouncementsComponent } from './my-announcements.component';

describe('MyAnnouncementsComponent', () => {
  const api = jasmine.createSpyObj('AnnouncementService', ['received', 'markRead']);
  const notifications = { pending: signal<PendingNotification[]>([]), refresh: jasmine.createSpy('refresh') };
  const summary = { refresh: jasmine.createSpy('refresh') };
  async function create(items = [receivedAnnouncementFixture(), receivedAnnouncementFixture({ id: 'a2', title: 'Déjà lue', read: true })]) {
    for (const spy of [api.received, api.markRead, summary.refresh]) spy.calls.reset();
    api.received.and.returnValue(of(pageOf(items)));
    api.markRead.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [MyAnnouncementsComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: NotificationService, useValue: notifications }, { provide: AnnouncementService, useValue: api }, { provide: CommunicationSummaryService, useValue: summary }] });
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
    fixture.componentInstance['refresh']();
    expect(notifications.refresh).toHaveBeenCalledTimes(1);
    notifications.pending.set([]);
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
    fixture.componentInstance['filter'](true); await fixture.whenStable();
    expect(api.received).toHaveBeenCalledWith(true, 0);
    expect(root.textContent).toContain('Toutes vos notifications sont lues');
  });
});
