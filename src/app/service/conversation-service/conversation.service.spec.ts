import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ConversationService } from './conversation.service';

describe('ConversationService', () => {
  const school = `${environment.apiUrl}/establishments/school/conversations`;
  const guardian = `${environment.apiUrl}/guardians/me/conversations`;
  let service: ConversationService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ConversationService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sépare la boîte de l’école et celle du tuteur', () => {
    service.list({ establishmentId: 'school' }, 'INTERNAL').subscribe();
    expect(http.expectOne(`${school}?kind=INTERNAL&page=0&size=10`).request.method).toBe('GET');
    service.list({ guardian: true }, 'INTERNAL').subscribe();
    expect(http.expectOne(`${guardian}?page=0&size=10`).request.params.has('kind')).toBeFalse();
    service.messages({ guardian: true }, 'c1', 1).subscribe();
    http.expectOne(`${guardian}/c1/messages?page=1&size=20`);
  });

  it('crée une conversation de chaque côté', () => {
    service.create('school', { kind: 'INTERNAL', subject: 'Objet', body: 'Texte', employeeIds: ['e1'] }).subscribe();
    expect(http.expectOne(school).request.body).toEqual({ kind: 'INTERNAL', subject: 'Objet', body: 'Texte', employeeIds: ['e1'] });
    service.createAsGuardian({ establishmentId: 'school', studentId: 's1', subject: 'Objet', body: 'Texte' }).subscribe();
    expect(http.expectOne(guardian).request.body.studentId).toBe('s1');
  });

  it('répond, clôt et recherche des destinataires', () => {
    service.reply({ establishmentId: 'school' }, 'c1', 'Bonjour', 'id-1').subscribe();
    expect(http.expectOne(`${school}/c1/messages`).request.body).toEqual({ body: 'Bonjour', clientMessageId: 'id-1' });
    service.close('school', 'c1').subscribe();
    http.expectOne(`${school}/c1/close`);
    service.recipients('school', 'ada').subscribe();
    http.expectOne(`${school}/recipients?search=ada`);
  });

  it('marque une conversation comme lue', () => {
    service.markRead({ guardian: true }, 'c1').subscribe();
    expect(http.expectOne(`${guardian}/c1/read`).request.method).toBe('POST');
  });
});
