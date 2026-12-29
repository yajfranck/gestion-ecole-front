import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../../shared/workspace-context.service';
import { CommunicationSummaryService } from '../communication-summary-service/communication-summary.service';
import { PaymentChangeAlertService } from '../payment-change-alert-service/payment-change-alert.service';
import { NotificationService } from './notification.service';

describe('NotificationService', () => {
  function create(schools: Record<string, string[]>, permissions: string[] = [], reviewed: string | null = null) {
    const changes = { school: signal(reviewed), count: signal(3), refresh: jasmine.createSpy('refresh') };
    const summary = { summary: signal({ unreadAnnouncements: 1, unreadMessages: 2 }), refresh: jasmine.createSpy('refresh') };
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(),
      { provide: CommunicationSummaryService, useValue: summary }, { provide: PaymentChangeAlertService, useValue: changes },
      { provide: WorkspaceAccessService, useValue: { establishmentPermissions: () => schools, has: (permission: string) => permissions.includes(permission), hasPermission: (permission: string, id: string) => !!schools[id]?.includes(permission) } }] });
    return { service: TestBed.inject(NotificationService), summary, changes };
  }

  it('réunit annonces, messages et demandes de la caisse', () => {
    const { service, summary, changes } = create({ school: ['can_conversation_read'] }, [], 'school');
    expect(service.count()).toBe(6);
    expect(service.pending().map(item => item.link)).toEqual([['/establishments', 'school', 'conversations'], ['/establishments', 'school', 'payment-changes']]);
    expect(service.pending().map(item => item.text)).toEqual(['Vous avez 2 messages non lus.', '3 demandes de la caisse attendent votre validation.']);
    service.refresh();
    expect(summary.refresh).toHaveBeenCalledTimes(1);
    expect(changes.refresh).toHaveBeenCalledTimes(1);
  });

  it('ouvre la boîte de l’école courante, sinon celle du parent', () => {
    const { service } = create({ other: ['can_conversation_read'], school: ['can_conversation_read'] });
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school', establishmentName: 'École', academicYearId: null, academicYearName: null });
    expect(service.pending()[0].link).toEqual(['/establishments', 'school', 'conversations']);
    TestBed.resetTestingModule();
    expect(create({}, ['can_guardian_read_children']).service.pending().map(item => item.link)).toEqual([['/parent/messages']]);
  });

  it('ignore les messages et demandes que le compte ne peut pas ouvrir', () => {
    const { service } = create({});
    expect(service.pending()).toEqual([]);
    expect(service.count()).toBe(1);
  });
});
