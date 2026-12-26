import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { STUDENT_STATUS_LABELS, StudentStatus } from '../../../models/student/student-status.model';
import { StudentStatusBadgeComponent } from './student-status-badge.component';

describe('StudentStatusBadgeComponent', () => {
  it('écrit chaque statut en français', () => {
    TestBed.configureTestingModule({ imports: [StudentStatusBadgeComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(StudentStatusBadgeComponent);
    for (const [status, label] of Object.entries(STUDENT_STATUS_LABELS)) {
      fixture.componentRef.setInput('status', status as StudentStatus);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent.trim()).toBe(label);
    }
  });
});
