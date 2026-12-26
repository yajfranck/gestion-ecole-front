import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Student } from '../../../models/student/student.model';
import { StudentService } from '../../../service/student-service/student.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { StudentStatusHistoryComponent } from './student-status-history.component';

const student: Student = { id: 'st-1', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true, status: 'PRE_REGISTERED' };

describe('StudentStatusHistoryComponent', () => {
  const api = jasmine.createSpyObj('StudentService', ['getStatusHistory']);
  function create() {
    TestBed.configureTestingModule({ imports: [StudentStatusHistoryComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(['can_student_read']), { provide: StudentService, useValue: api }] });
    const fixture = TestBed.createComponent(StudentStatusHistoryComponent);
    fixture.componentRef.setInput('student', student); fixture.detectChanges(); fixture.detectChanges();
    return fixture;
  }

  it('affiche statut actuel, motif, destination et auteur', () => {
    api.getStatusHistory.and.returnValue(of([
      { id: '2', fromStatus: 'TRANSFERRED', toStatus: 'PRE_REGISTERED', reason: null, effectiveDate: '2027-01-04', destinationSchool: null, changedBy: 'chef@example.org', changedAt: '2027-01-04T08:00:00Z' },
      { id: '1', fromStatus: null, toStatus: 'TRANSFERRED', reason: 'Déménagement', effectiveDate: '2026-10-01', destinationSchool: 'École du Sud', changedBy: 'chef@example.org', changedAt: '2026-10-02T08:00:00Z' }
    ]));
    const root = create().nativeElement as HTMLElement;
    expect(root.querySelector('h3')!.textContent).toContain('Préinscrit');
    const items = [...root.querySelectorAll('li')].map(item => item.textContent!);
    expect(items[0]).toContain('Transféré'); expect(items[0]).toContain('04/01/2027');
    expect(items[1]).toContain('Déménagement'); expect(items[1]).toContain('École du Sud'); expect(items[1]).toContain('chef@example.org');
  });

  it('distingue un historique vide d’une erreur, avec nouvel essai', () => {
    api.getStatusHistory.and.returnValue(throwError(() => new Error('réseau')));
    const fixture = create();
    expect(fixture.nativeElement.textContent).toContain('Réessayer');
    api.getStatusHistory.and.returnValue(of([]));
    fixture.nativeElement.querySelector('button').click(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun changement de statut enregistré.');
  });
});
