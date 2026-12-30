import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import type { Student } from '../../../models/student/student.model';
import type { StudentStatus } from '../../../models/student/student-status.model';
import { StudentService } from '../../../service/student-service/student.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { StudentStatusFormComponent } from './student-status-form.component';

describe('StudentStatusFormComponent', () => {
  const api = jasmine.createSpyObj('StudentService', ['updateStatus']);
  function create(status: StudentStatus = 'ACTIVE', permissions = ['can_student_status_update']) {
    api.updateStatus.calls.reset();
    TestBed.configureTestingModule({ imports: [StudentStatusFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions), { provide: StudentService, useValue: api }] });
    const fixture = TestBed.createComponent(StudentStatusFormComponent);
    const student: Student = { id: 'st-1', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: status !== 'ARCHIVED', status };
    fixture.componentRef.setInput('student', student); fixture.detectChanges();
    return fixture;
  }
  const options = (fixture: ReturnType<typeof create>) => [...(fixture.nativeElement as HTMLElement).querySelectorAll('option')].slice(1).map(option => option.textContent!.trim());

  it('ne propose jamais « Actif » et réserve la réintégration aux dossiers fermés', () => {
    expect(options(create('ACTIVE'))).toEqual(['Transféré', 'Sorti', 'Archivé']);
    TestBed.resetTestingModule();
    expect(options(create('TRANSFERRED'))).toEqual(['Réintégrer (préinscrit)', 'Sorti', 'Archivé']);
    TestBed.resetTestingModule();
    expect(options(create('ARCHIVED'))).toEqual(['Réintégrer (préinscrit)']);
  });

  it('exige un motif pour un transfert et n’envoie qu’une fois', () => {
    const fixture = create(); const component = fixture.componentInstance;
    component['save'](); expect(component['error']()).toContain('nouveau statut');
    component['status'].set('TRANSFERRED'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[name="destinationSchool"]')).not.toBeNull();
    component['save'](); expect(component['error']()).toContain('motif'); expect(api.updateStatus).not.toHaveBeenCalled();
    api.updateStatus.and.returnValue(new Subject());
    component['reason'] = ' Déménagement '; component['destinationSchool'] = ' École du Sud '; component['effectiveDate'] = '2026-10-01';
    component['save'](); component['save']();
    expect(api.updateStatus).toHaveBeenCalledOnceWith('school', 'st-1', { status: 'TRANSFERRED', reason: 'Déménagement', effectiveDate: '2026-10-01', destinationSchool: 'École du Sud' });
  });

  it('n’envoie pas l’école de destination pour un autre statut', () => {
    const component = create('TRANSFERRED').componentInstance;
    api.updateStatus.and.returnValue(of({ id: 'st-1' }));
    component['destinationSchool'] = 'École du Sud'; component['status'].set('PRE_REGISTERED'); component['save']();
    expect(api.updateStatus).toHaveBeenCalledOnceWith('school', 'st-1', { status: 'PRE_REGISTERED' });
  });

  it('explique une inscription en cours et un dossier modifié entre-temps', () => {
    const component = create().componentInstance;
    component['status'].set('LEFT'); component['reason'] = 'Départ';
    const conflict = (code: string) => throwError(() => new HttpErrorResponse({ status: 409, error: { code } }));
    api.updateStatus.and.returnValue(conflict('STUDENT_ACTIVE_ENROLLMENT'));
    component['save'](); expect(component['error']()).toContain('Annulez-la d’abord depuis Finances › Historique');
    api.updateStatus.and.returnValue(conflict('STUDENT_STATUS_UNCHANGED'));
    component['save'](); expect(component['error']()).toContain('modifié entre-temps');
    expect(component['reason']).toBe('Départ');
  });

  it('n’envoie rien sans la permission', () => {
    const component = create('ACTIVE', []).componentInstance;
    component['status'].set('ARCHIVED'); component['save']();
    expect(api.updateStatus).not.toHaveBeenCalled();
  });
});
