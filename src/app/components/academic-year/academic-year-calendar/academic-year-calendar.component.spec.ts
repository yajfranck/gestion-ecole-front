import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AcademicYearCalendarComponent } from './academic-year-calendar.component';

describe('AcademicYearCalendarComponent', () => {
  const year = { id: 'year-1', establishmentId: 'school-1', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true };

  beforeEach(() => TestBed.configureTestingModule({
    imports: [AcademicYearCalendarComponent],
    providers: [providePermissionFixture(['can_academic_period_read', 'can_academic_period_create', 'can_academic_year_update', 'can_academic_year_delete'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  it('affiche les paramètres et les périodes de l’année sélectionnée', () => {
    const http = TestBed.inject(HttpTestingController);
    const context = TestBed.inject(WorkspaceContextService);
    context.selectEstablishment({ id: 'school-1', code: 'S1', name: 'École', enabled: true, createdAt: '', updatedAt: '' });
    context.selectAcademicYear(year);

    const fixture = TestBed.createComponent(AcademicYearCalendarComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-1/periods`).flush([]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Informations de l’année scolaire');
    expect(text).toContain('Périodes');
    http.verify();
  });

  it('ne rend rien sans année sélectionnée', () => {
    const fixture = TestBed.createComponent(AcademicYearCalendarComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('ouvre la reprise de l’année précédente avec la permission dédiée', () => {
    const http = TestBed.inject(HttpTestingController);
    const access = TestBed.inject(WorkspaceAccessService);
    (access.authorities as unknown as { set(value: string[]): void }).set(['can_school_year_rollover']);
    const context = TestBed.inject(WorkspaceContextService);
    context.selectEstablishment({ id: 'school-1', name: 'École' });
    context.selectAcademicYear(year);
    const fixture = TestBed.createComponent(AcademicYearCalendarComponent);
    fixture.detectChanges();
    const button = ([...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[]).find(item => item.textContent?.includes('Préparer la reprise'))!;
    button.click(); fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-1/classrooms/rollover`).flush({ targetYear: year, sourceYear: null, classrooms: [], financeAvailable: false, fees: [], feeTypes: [], paymentMethods: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('rien à reprendre');
  });
});
