import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { CommunicationIndicatorComponent } from './communication-indicator.component';

describe('CommunicationIndicatorComponent', () => {
  const allowed = signal(true);
  const summary = { allowed, summary: signal({ unreadAnnouncements: 1, unreadMessages: 120 }), refreshOnNavigation: jasmine.createSpy('refreshOnNavigation') };
  async function create(schools: Record<string, string[]>, permissions: string[] = []) {
    summary.refreshOnNavigation.calls.reset();
    TestBed.configureTestingModule({ imports: [CommunicationIndicatorComponent], providers: [provideZonelessChangeDetection(), provideRouter([{ path: 'announcements', children: [] }]),
      { provide: CommunicationSummaryService, useValue: summary },
      { provide: WorkspaceAccessService, useValue: { establishmentPermissions: () => schools, has: (permission: string) => permissions.includes(permission), hasPermission: (permission: string, id: string) => !!schools[id]?.includes(permission) } }] });
    const fixture = TestBed.createComponent(CommunicationIndicatorComponent);
    await fixture.whenStable();
    return { fixture, links: () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')] };
  }
  beforeEach(() => allowed.set(true));

  it('annonce les nombres de non lus aux lecteurs d’écran', async () => {
    const { links } = await create({ school: ['can_conversation_read'] });
    expect(links().map(link => link.getAttribute('aria-label'))).toEqual(['Annonces : 1 non lue', 'Messages : 120 non lus']);
    expect(links()[1].textContent).toContain('99+');
  });

  it('ouvre la boîte de l’école courante, sinon celle du parent', async () => {
    const { fixture, links } = await create({ other: ['can_conversation_read'], school: ['can_conversation_read'] });
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school', establishmentName: 'École', academicYearId: null, academicYearName: null });
    await fixture.whenStable();
    expect(links()[1].getAttribute('href')).toBe('/establishments/school/conversations');
    TestBed.resetTestingModule();
    expect((await create({}, ['can_guardian_read_children'])).links()[1].getAttribute('href')).toBe('/parent/messages');
    TestBed.resetTestingModule();
    expect((await create({})).links().length).toBe(1);
  });

  it('actualise à la navigation et disparaît sans permission', async () => {
    const { fixture, links } = await create({});
    await TestBed.inject(Router).navigateByUrl('/announcements');
    expect(summary.refreshOnNavigation).toHaveBeenCalledTimes(2);
    allowed.set(false); await fixture.whenStable();
    expect(links().length).toBe(0);
  });
});
