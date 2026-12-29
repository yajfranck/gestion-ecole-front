import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService } from '../../../service/notification-service/notification.service';
import { CommunicationIndicatorComponent } from './communication-indicator.component';

describe('CommunicationIndicatorComponent', () => {
  const allowed = signal(true);
  const count = signal(0);
  const summary = { allowed, refreshOnNavigation: jasmine.createSpy('refreshOnNavigation') };
  async function create() {
    summary.refreshOnNavigation.calls.reset();
    TestBed.configureTestingModule({ imports: [CommunicationIndicatorComponent], providers: [provideZonelessChangeDetection(), provideRouter([{ path: 'announcements', children: [] }]),
      { provide: CommunicationSummaryService, useValue: summary }, { provide: NotificationService, useValue: { count } }] });
    const fixture = TestBed.createComponent(CommunicationIndicatorComponent);
    await fixture.whenStable();
    return { fixture, links: () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')] };
  }
  beforeEach(() => { allowed.set(true); count.set(0); });

  it('affiche une seule cloche avec le nombre de notifications', async () => {
    const { fixture, links } = await create();
    expect(links().map(link => link.getAttribute('aria-label'))).toEqual(['Notifications']);
    count.set(120); await fixture.whenStable();
    expect(links().map(link => link.getAttribute('aria-label'))).toEqual(['Notifications : 120 en attente']);
    expect(links()[0].textContent).toContain('99+');
  });

  it('actualise à la navigation et disparaît sans permission', async () => {
    const { fixture, links } = await create();
    await TestBed.inject(Router).navigateByUrl('/announcements');
    expect(summary.refreshOnNavigation).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event('focus'));
    expect(summary.refreshOnNavigation).toHaveBeenCalledTimes(3);
    allowed.set(false); await fixture.whenStable();
    expect(links().length).toBe(0);
  });
});
