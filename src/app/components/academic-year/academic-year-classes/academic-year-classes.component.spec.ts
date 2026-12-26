import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { pageOf } from '../../../testing/page-fixture';
import { AcademicYearClassesComponent } from './academic-year-classes.component';

describe('AcademicYearClassesComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1`;

  beforeEach(() => TestBed.configureTestingModule({
    imports: [AcademicYearClassesComponent],
    providers: [providePermissionFixture(['can_school_class_read', 'can_school_class_create', 'can_school_class_update', 'can_school_class_delete'], ['school', 'school-1', 'other-school']),
      provideZonelessChangeDetection(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school-1', academicYearId: 'year-1' }), queryParamMap: convertToParamMap({}) } } }
    ]
  }));

  it('gère les classes de l’année depuis une seule entrée', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AcademicYearClassesComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url === `${base}/classes/series`).flush([]);
    http.expectOne(request => request.url === `${base}/classes/search`).flush(pageOf([]));
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Gestion des classes');
    expect(text).toContain('Nouvelle classe');
    expect(text).not.toContain('Niveau');
    http.verify();
  });
});
