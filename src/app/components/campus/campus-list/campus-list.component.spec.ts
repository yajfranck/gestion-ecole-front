import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { CampusAccessService } from '../../../core/campus-access.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { CampusListComponent } from './campus-list.component';

const ALL = ['can_campus_read', 'can_campus_create', 'can_campus_update', 'can_campus_delete'];
const north = { id: 'north', establishmentId: 'school', code: 'N', name: 'Nord', address: 'Rue 1', city: 'Douala', phone: null, enabled: true, createdAt: '', updatedAt: '' };
import { ToastService } from '../../../service/toast-service/toast.service';

describe('CampusListComponent', () => {
  const access = jasmine.createSpyObj('CampusAccessService', ['refresh', 'available', 'campuses']);
  let http: HttpTestingController;
  function create(permissions = ALL, year = true) {
    access.refresh.calls.reset();
    TestBed.configureTestingModule({ imports: [CampusListComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      providePermissionFixture(permissions, ['school']), { provide: CampusAccessService, useValue: access },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ establishmentId: 'school' })) } }] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school', establishmentName: 'École', academicYearId: year ? 'year' : null, academicYearName: year ? '2026-2027' : null });
    const fixture = TestBed.createComponent(CampusListComponent); fixture.detectChanges();
    return fixture;
  }
  const list = () => http.expectOne(request => request.method === 'GET' && request.url.endsWith('/school/campuses'));
  const summary = () => http.expectOne(request => request.url.endsWith('/school/campuses/summary'));
  const text = (fixture: ReturnType<typeof create>) => (fixture.nativeElement as HTMLElement).textContent!;
  afterEach(() => http.verify());

  it('affiche les campus avec les salles et inscrits de l’année ouverte', () => {
    const fixture = create();
    list().flush([north]);
    const request = summary(); expect(request.request.params.get('academicYearId')).toBe('year');
    request.flush([{ campusId: 'north', campusName: 'Nord', classroomCount: 3, capacity: 120, enrolledCount: 97 }, { campusId: null, campusName: null, classroomCount: 1, capacity: 30, enrolledCount: 2 }]);
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map(row => row.textContent!);
    expect(rows[0]).toContain('Nord'); expect(rows[0]).toContain('120'); expect(rows[0]).toContain('97');
    expect(rows[1]).toContain('Sans campus');
  });

  it('reste utilisable sans année et ne demande pas de synthèse', () => {
    const fixture = create(ALL, false);
    list().flush([]); fixture.detectChanges();
    expect(text(fixture)).toContain('Choisissez une année scolaire');
    expect(text(fixture)).toContain('Aucun campus');
  });

  it('explique que la licence ne comprend pas l’option', () => {
    const fixture = create();
    list().flush({}, { status: 403, statusText: 'Forbidden' }); summary().flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(text(fixture)).toContain('n’est pas comprise dans la licence');
    expect(text(fixture)).not.toContain('Ajouter un campus');
  });

  it('relit la liste avec les campus archivés, sans action sur ceux-ci', () => {
    const fixture = create();
    list().flush([]); summary().flush([]);
    fixture.componentInstance['toggleArchived'](true);
    const request = list(); expect(request.request.params.get('includeArchived')).toBe('true');
    request.flush([{ ...north, enabled: false }]); fixture.detectChanges();
    expect(text(fixture)).toContain('Archivé');
    expect(fixture.nativeElement.querySelector('app-table-actions')).toBeNull();
  });

  it('explique un archivage refusé, puis actualise tout après un succès', () => {
    const fixture = create();
    spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.callFake((_message, accept) => accept());
    list().flush([north]); summary().flush([]);
    const remove = () => http.expectOne(request => request.method === 'DELETE' && request.url.endsWith('/campuses/north'));
    fixture.componentInstance['archive'](north); fixture.componentInstance['archive'](north);
    remove().flush({}, { status: 409, statusText: 'Conflict' }); fixture.detectChanges();
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('changez leur campus');
    fixture.componentInstance['archive'](north); remove().flush(null);
    list().flush([]); summary().flush([]);
    expect(access.refresh).toHaveBeenCalledTimes(1);
  });

  it('masque les actions en lecture seule et n’interroge rien sans lecture', () => {
    const fixture = create(['can_campus_read']);
    list().flush([north]); summary().flush([]); fixture.detectChanges();
    expect(text(fixture)).not.toContain('Ajouter un campus');
    expect(text(fixture)).not.toContain('Archiver');
    TestBed.resetTestingModule();
    expect(text(create([]))).toContain('n’est pas autorisée');
  });
});
