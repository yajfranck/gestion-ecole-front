import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ClassroomAssignmentService } from './classroom-assignment.service';

describe('ClassroomAssignmentService', () => {
  const base = `${environment.apiUrl}/establishments/school/school-years/year/classes/class`;
  let api: ClassroomAssignmentService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ClassroomAssignmentService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lit les inscrits de la classe avec recherche, filtre sans salle et pagination', () => {
    api.getCandidates('school', 'year', 'class', { search: '  ada ', withoutClassroomOnly: true, page: 2, size: 20 }).subscribe();
    const request = http.expectOne(req => req.url === `${base}/classroom-assignment-candidates`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('search')).toBe('ada');
    expect(request.request.params.get('withoutClassroomOnly')).toBe('true');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('20');
    expect(request.request.params.has('studentId')).toBeFalse();
    request.flush({ content: [], page: 2, first: false, last: true, totalElements: 40, totalPages: 3 });
  });

  it('répète studentId pour les élèves cochés et n’envoie alors ni recherche ni filtre', () => {
    api.getCandidates('school', 'year', 'class', { studentIds: ['s-1', 's-2'], search: 'ada', withoutClassroomOnly: true, size: 100 }).subscribe();
    const request = http.expectOne(req => req.url === `${base}/classroom-assignment-candidates`);
    expect(request.request.params.getAll('studentId')).toEqual(['s-1', 's-2']);
    expect(request.request.params.has('search')).toBeFalse();
    expect(request.request.params.has('withoutClassroomOnly')).toBeFalse();
    expect(request.request.params.get('size')).toBe('100');
    request.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  });

  it('rattache un lot par PUT sur la salle, sans en-tête d’idempotence', () => {
    api.assign('school', 'year', 'class', 'room', ['s-1', 's-2']).subscribe();
    const request = http.expectOne(`${base}/classrooms/room/students`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ studentIds: ['s-1', 's-2'] });
    expect(request.request.headers.has('Idempotency-Key')).toBeFalse();
    request.flush({ schoolClassId: 'class', classroomId: 'room', assignedCount: 2, unchangedCount: 0, occupiedSeats: 2, remainingSeats: 28, assignments: [] });
  });
});
