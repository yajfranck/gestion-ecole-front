import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { SubjectService } from './subject.service';

describe('SubjectService', () => {
  let service: SubjectService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/establishments/school-1`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SubjectService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('manages subjects', () => {
    service.getSubject('school-1', 's-1').subscribe();
    http.expectOne(`${base}/subjects/s-1`).flush({});
    const subjects = [{ id: 's-1', establishmentId: 'school-1', code: 'MATH', name: 'Mathematics', enabled: true }];
    const created = jasmine.createSpy('created');
    service.createSubjects('school-1', { subjects: [{ code: 'MATH', name: 'Mathematics' }] }).subscribe(created);
    const create = http.expectOne(`${base}/subjects`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ subjects: [{ code: 'MATH', name: 'Mathematics' }] });
    create.flush(subjects, { status: 201, statusText: 'Created' });
    expect(created).toHaveBeenCalledWith(subjects);
    service.updateSubject('school-1', 's-1', { code: 'MATH', name: 'Maths' }).subscribe();
    const update = http.expectOne(`${base}/subjects/s-1`);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ code: 'MATH', name: 'Maths' });
    update.flush({});
    service.archiveSubject('school-1', 's-1').subscribe();
    const archive = http.expectOne(`${base}/subjects/s-1`);
    expect(archive.request.method).toBe('DELETE');
    archive.flush(null);
  });

  it('assigns and unassigns a subject to a class', () => {
    const url = `${base}/school-years/year-1/classes/class-1/subjects`;
    service.getClassSubjects('school-1', 'year-1', 'class-1').subscribe();
    http.expectOne(url).flush([]);
    service.assignSubject('school-1', 'year-1', 'class-1', 's-1').subscribe();
    const assign = http.expectOne(`${url}/s-1`);
    expect(assign.request.method).toBe('PUT');
    assign.flush({});
    service.unassignSubject('school-1', 'year-1', 'class-1', 's-1').subscribe();
    const unassign = http.expectOne(`${url}/s-1`);
    expect(unassign.request.method).toBe('DELETE');
    unassign.flush(null);
  });

  it('lit une page de matières avec recherche par nom ou code', () => {
    let total = 0;
    service.getSubjectsPage('school-1', 2, 20, '  math ').subscribe(page => total = page.totalElements);
    const request = http.expectOne(r => r.url === `${base}/subjects`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('20');
    expect(request.request.params.get('search')).toBe('math');
    request.flush({ content: [], page: 2, first: false, last: true, totalElements: 41, totalPages: 3 });
    expect(total).toBe(41);
    service.getSubjectsPage('school-1', 0, 20, '   ').subscribe();
    const blank = http.expectOne(r => r.url === `${base}/subjects`);
    expect(blank.request.params.has('search')).toBeFalse();
    blank.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  });

  it('lit toutes les matières par pages de 100 tant que last vaut false', () => {
    const subject = (id: string) => ({ id, establishmentId: 'school-1', code: id, name: id, enabled: true });
    let all: unknown[] = [];
    service.getSubjects('school-1').subscribe(value => all = value);
    const first = http.expectOne(r => r.url === `${base}/subjects`);
    expect(first.request.params.get('page')).toBe('0');
    expect(first.request.params.get('size')).toBe('100');
    expect(first.request.params.has('search')).toBeFalse();
    first.flush({ content: [subject('a')], page: 0, first: true, last: false, totalElements: 2, totalPages: 2 });
    const second = http.expectOne(r => r.url === `${base}/subjects`);
    expect(second.request.params.get('page')).toBe('1');
    second.flush({ content: [subject('b')], page: 1, first: false, last: true, totalElements: 2, totalPages: 2 });
    expect(all).toEqual([subject('a'), subject('b')]);
  });

  it('crée un lot sur la route principale et conserve l’ordre des réponses, avec ou sans code', () => {
    const request = { subjects: [{ name: 'Mathématiques', code: 'MATH' }, { name: 'Français' }] };
    const response = request.subjects.map((item, index) => ({ ...item, id: `subject-${index}`, establishmentId: 'school-1', enabled: true }));
    const created = jasmine.createSpy('created');
    service.createSubjects('school-1', request).subscribe(created);
    const call = http.expectOne(`${base}/subjects`);
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(request);
    http.expectNone(`${base}/subjects/batch`);
    call.flush(response, { status: 201, statusText: 'Created' });
    expect(created).toHaveBeenCalledWith(response);
  });
});
