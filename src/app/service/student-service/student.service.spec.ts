import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { StudentService } from './student.service';

describe('StudentService', () => {
  let service: StudentService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/establishments/school-1/students`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(StudentService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  const page = (content: unknown[], pageNumber: number, last: boolean) =>
    ({ content, page: pageNumber, first: pageNumber === 0, last, totalElements: 3, totalPages: 2 });

  it('requests a page of students', () => {
    let result: unknown;
    service.getStudents('school-1', 1, 2).subscribe(value => result = value);
    const request = http.expectOne(r => r.url === url);
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('size')).toBe('2');
    request.flush(page([], 1, true));
    expect((result as { last: boolean }).last).toBeTrue();
  });

  it('filtre par statut, change le statut et lit l’historique', () => {
    service.getStudents('school-1', 0, 20, '', 'LEFT').subscribe();
    http.expectOne(`${url}?page=0&size=20&status=LEFT`).flush(page([], 0, true));
    service.updateStatus('school-1', 'st-1', { status: 'LEFT', reason: 'Déménagement' }).subscribe();
    const change = http.expectOne(`${url}/st-1/status`);
    expect(change.request.method).toBe('PATCH');
    expect(change.request.body).toEqual({ status: 'LEFT', reason: 'Déménagement' });
    change.flush({});
    service.getStatusHistory('school-1', 'st-1').subscribe();
    expect(http.expectOne(`${url}/st-1/status-history`).request.method).toBe('GET');
  });

  it('transmet la recherche par nom au serveur, sans paramètre vide', () => {
    service.getStudents('school-1', 0, 20, '  Ada Lovelace ').subscribe();
    const request = http.expectOne(r => r.url === url);
    expect(request.request.params.get('search')).toBe('Ada Lovelace');
    request.flush(page([], 0, true));
    service.getStudents('school-1', 0, 20, '   ').subscribe();
    const empty = http.expectOne(r => r.url === url);
    expect(empty.request.params.has('search')).toBeFalse();
    empty.flush(page([], 0, true));
  });

  it('loads every page of students', () => {
    let students: unknown[] = [];
    service.getAllStudents('school-1').subscribe(value => students = value);
    const first = http.expectOne(r => r.url === url && r.params.get('page') === '0');
    expect(first.request.params.get('size')).toBe('100');
    first.flush(page([{ id: 'a' }, { id: 'b' }], 0, false));
    http.expectOne(r => r.url === url && r.params.get('page') === '1').flush(page([{ id: 'c' }], 1, true));
    expect(students.length).toBe(3);
  });

  it('creates students within an establishment', () => {
    service.createStudent('school-1', { firstName: 'Ada', lastName: 'Lovelace' }).subscribe();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    request.flush({});
  });

  it('updates student names and archives a student', () => {
    service.updateStudent('school-1', 'student-1', { firstName: 'Augusta' }).subscribe();
    const updateRequest = http.expectOne(`${url}/student-1`);
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual({ firstName: 'Augusta' });
    updateRequest.flush({ id: 'student-1', firstName: 'Augusta' });

    service.archiveStudent('school-1', 'student-1').subscribe();
    const archiveRequest = http.expectOne(`${url}/student-1`);
    expect(archiveRequest.request.method).toBe('DELETE');
    archiveRequest.flush(null, { status: 204, statusText: 'No Content' });
  });
});
