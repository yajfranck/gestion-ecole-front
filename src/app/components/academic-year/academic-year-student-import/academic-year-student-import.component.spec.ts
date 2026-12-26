import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { StudentImportService } from '../../../service/student-import-service/student-import.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import type { StudentImport } from '../../../models/student/student-import.model';
import { AcademicYearStudentImportComponent } from './academic-year-student-import.component';

describe('AcademicYearStudentImportComponent', () => {
  const rights = ['can_student_import', 'can_student_create', 'can_enrollment_create', 'can_guardian_link'];
  const accepted: StudentImport = {
    id: 'import', establishmentId: 'school', academicYearId: 'year', status: 'PENDING', totalRows: 2,
    importedCount: 0, invitationCount: 0, failedInvitationCount: 0, failureCode: null, requestedBy: 'secretariat',
    createdAt: '2026-12-12T09:00:00Z', startedAt: null, finishedAt: null, errors: []
  };

  let api: jasmine.SpyObj<StudentImportService>;

  beforeEach(() => {
    jasmine.clock().install();
    api = jasmine.createSpyObj<StudentImportService>('StudentImportService', ['submit', 'get']);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        providePermissionFixture(rights),
        { provide: StudentImportService, useValue: api },
        { provide: FileDownloadService, useValue: { save: jasmine.createSpy('save') } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school', academicYearId: 'year' }) } } }
      ]
    });
  });

  afterEach(() => jasmine.clock().uninstall());

  function mount() {
    const fixture = TestBed.createComponent(AcademicYearStudentImportComponent);
    fixture.detectChanges();
    return fixture;
  }

  const csv = (size = 10) => new File(['x'.repeat(size)], 'eleves.csv', { type: 'text/csv' });

  function choose(fixture: ReturnType<typeof mount>, file: File) {
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  const launch = (fixture: ReturnType<typeof mount>) => {
    (fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .forEach((button) => { if (button.textContent?.includes('Lancer l’import')) button.click(); });
    fixture.detectChanges();
  };

  it('suit l’import toutes les 2 secondes par l’identifiant du corps, puis s’arrête', () => {
    api.submit.and.returnValue(of(accepted));
    api.get.and.returnValues(
      of({ ...accepted, status: 'PROCESSING' as const }),
      of({ ...accepted, status: 'COMPLETED' as const, importedCount: 2, invitationCount: 1 })
    );
    const fixture = mount();
    choose(fixture, csv());
    launch(fixture);

    expect(api.submit).toHaveBeenCalledOnceWith('school', 'year', jasmine.any(File), '');
    expect(api.get).not.toHaveBeenCalled();

    jasmine.clock().tick(2000);
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledOnceWith('school', 'year', 'import');

    jasmine.clock().tick(2000);
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain('2 élève(s) enregistré(s)');

    // L'import est terminé : plus aucune interrogation du serveur.
    jasmine.clock().tick(10000);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('détaille les lignes à corriger d’un import en échec', () => {
    api.submit.and.returnValue(of(accepted));
    api.get.and.returnValue(of({
      ...accepted, status: 'FAILED' as const, failureCode: 'INVALID_ROWS' as const,
      errors: [{ line: 3, column: 'classe', code: 'UNKNOWN_CLASS' as const, message: 'Classe ou salle introuvable' }]
    }));
    const fixture = mount();
    choose(fixture, csv());
    launch(fixture);
    jasmine.clock().tick(2000);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Des lignes sont à corriger');
    expect(text).toContain('Classe ou salle introuvable');
    expect(text).toContain('classe');
  });

  it('refuse un fichier de plus de 1 Mo sans appeler le serveur', () => {
    const fixture = mount();
    choose(fixture, csv(1_000_001));
    launch(fixture);

    expect(api.submit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('dépasse 1 Mo');
  });

  it('affiche le refus du serveur au dépôt', () => {
    api.submit.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = mount();
    choose(fixture, csv());
    launch(fixture);

    expect(fixture.nativeElement.textContent).toContain('Accès refusé');
    expect(api.get).not.toHaveBeenCalled();
  });

  it('masque le dépôt sans les quatre droits exigés ensemble', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        providePermissionFixture(['can_student_import']),
        { provide: StudentImportService, useValue: api },
        { provide: FileDownloadService, useValue: { save: () => undefined } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school', academicYearId: 'year' }) } } }
      ]
    });
    const fixture = mount();

    expect(fixture.nativeElement.querySelector('input[type=file]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ne dispose pas des droits nécessaires');
  });

  it('transmet le motif d’approbation du report d’un compte habilité', () => {
    const access = TestBed.inject(WorkspaceAccessService);
    (access.authorities as unknown as { set(value: string[]): void }).set([...rights, 'can_payment_schedule_override']);
    api.submit.and.returnValue(of(accepted));
    const fixture = mount();
    choose(fixture, csv());
    fixture.componentInstance['deferralReason'].set(' Accord ');
    fixture.componentInstance['submit']();
    expect(api.submit).toHaveBeenCalledOnceWith('school', 'year', jasmine.any(File), 'Accord');
  });
});
