import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { AcademicPeriodListComponent } from './academic-period-list.component';

describe('AcademicPeriodListComponent', () => {
  const url = `${environment.apiUrl}/establishments/school-1/school-years/year-1/periods`;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AcademicPeriodListComponent],
      providers: [providePermissionFixture(['can_academic_period_read', 'can_academic_period_create', 'can_academic_period_update', 'can_academic_period_delete'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  function create() {
    const fixture = TestBed.createComponent(AcademicPeriodListComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('yearStartsOn', '2026-09-01');
    fixture.componentRef.setInput('yearEndsOn', '2027-06-30');
    fixture.detectChanges();
    return fixture;
  }

  it('affiche les périodes de l’année', () => {
    const fixture = create();
    http.expectOne(url).flush([{ id: 'p-1', academicYearId: 'year-1', name: 'Période 1', startsOn: '2026-09-01', endsOn: '2026-12-20' }]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = [...root.querySelectorAll('tbody tr')].map(row => row.textContent!);
    expect(rows[0]).toContain('Période 1'); expect(rows[0]).toContain('16 semaines');
    expect(rows[1]).toContain('Hors période');
    expect(root.querySelectorAll('.month-grid').length).toBe(10);
    http.verify();
  });

  it('ouvre un formulaire vide pour ajouter, rempli pour modifier', async () => {
    const fixture = create();
    http.expectOne(url).flush([{ id: 'p-1', academicYearId: 'year-1', name: 'Période 1', startsOn: '2026-09-01', endsOn: '2026-12-20' }]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('[appTableAction="edit"]')!.click(); await fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('#period-name')!.value).toBe('Période 1');
    [...root.querySelectorAll('button')].find(button => button.textContent === 'Annuler')!.click(); await fixture.whenStable();
    expect(root.querySelector('dialog')).toBeNull();
    [...root.querySelectorAll('button')].find(button => button.textContent === 'Ajouter une période')!.click(); await fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('#period-name')!.value).toBe('');
  });

  it('indique l’absence de période', () => {
    const fixture = create();
    http.expectOne(url).flush([]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Aucune période configurée');
    http.verify();
  });
});
