import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { CommunicationSummaryService } from './communication-summary.service';

describe('CommunicationSummaryService', () => {
  const url = `${environment.apiUrl}/me/communication-summary`;
  const authorities = signal<string[]>([]);
  let service: CommunicationSummaryService;
  let http: HttpTestingController;
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-24T08:00:00Z'));
    authorities.set(['can_communication_read_self']);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      { provide: WorkspaceAccessService, useValue: { has: (permission: string) => authorities().includes(permission) } }] });
    service = TestBed.inject(CommunicationSummaryService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { jasmine.clock().uninstall(); http.verify(); });

  it('n’appelle pas le serveur sans la permission', () => {
    authorities.set([]);
    service.refresh();
    service.refreshOnNavigation();
    expect(http.match(url)).toEqual([]);
  });

  it('limite les lectures de navigation, mais actualise après une lecture', () => {
    service.refreshOnNavigation();
    http.expectOne(url).flush({ unreadAnnouncements: 2, unreadMessages: 1 });
    expect(service.summary()).toEqual({ unreadAnnouncements: 2, unreadMessages: 1 });
    service.refreshOnNavigation();
    http.expectNone(url);
    service.refresh();
    http.expectOne(url).flush({ unreadAnnouncements: 1, unreadMessages: 1 });
    jasmine.clock().tick(30_000);
    service.refreshOnNavigation();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Erreur' });
    expect(service.summary()?.unreadAnnouncements).toBe(1);
  });

  it('oublie les compteurs à la perte de la permission', () => {
    service.summary.set({ unreadAnnouncements: 2, unreadMessages: 1 });
    TestBed.tick();
    authorities.set([]);
    TestBed.tick();
    expect(service.summary()).toBeNull();
  });
});
