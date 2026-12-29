import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Classroom } from '../../../models/classroom/classroom.model';
import { GradeScope, GradingSettings } from '../../../models/grade/grade.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { GradeService } from '../../../service/grade-service/grade.service';
import { gradeError } from '../../../shared/grade-format';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { GradeEntryComponent } from '../grade-entry/grade-entry.component';
import { GradeResultsComponent } from '../grade-results/grade-results.component';
import { GradeSettingsComponent } from '../grade-settings/grade-settings.component';

type GradeTab = 'entry' | 'results' | 'settings';

@Component({
  selector: 'app-grade-workspace',
  imports: [FormsModule, GradeEntryComponent, GradeResultsComponent, GradeSettingsComponent],
  templateUrl: './grade-workspace.component.html'
})
export class GradeWorkspaceComponent {
  private readonly years = inject(AcademicYearService);
  private readonly classrooms = inject(ClassroomService);
  private readonly grades = inject(GradeService);
  private readonly pending = inject(PendingChangesService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly year = inject(WorkspaceContextService).academicYear;
  protected readonly scope = computed<GradeScope | null>(() => {
    const year = this.year();
    return year ? { establishmentId: year.establishmentId, academicYearId: year.id } : null;
  }, { equal: (a, b) => a?.academicYearId === b?.academicYearId });
  protected readonly canConfigure = computed(() => this.access.hasPermission('can_grade_configure', this.scope()?.establishmentId ?? ''));
  protected readonly tab = signal<GradeTab>('entry');
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly rooms = signal<Classroom[]>([]);
  protected readonly settings = signal<GradingSettings | null>(null);
  protected readonly classId = signal('');
  protected readonly classroomId = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly attempt = signal(0);

  constructor() {
    effect(onCleanup => {
      const scope = this.scope();
      this.attempt();
      untracked(() => { this.classes.set([]); this.classId.set(''); this.settings.set(null); this.error.set(null); });
      if (!scope) return;
      const request = forkJoin([this.years.getClasses(scope.establishmentId, scope.academicYearId), this.grades.getSettings(scope)]).subscribe({
        next: ([classes, settings]) => { this.classes.set(classes.filter(item => item.enabled)); this.settings.set(settings); },
        error: (error: unknown) => this.error.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
    effect(onCleanup => {
      const classId = this.classId();
      const scope = untracked(this.scope);
      untracked(() => { this.rooms.set([]); this.classroomId.set(''); });
      if (!classId || !scope) return;
      const request: Subscription = this.classrooms.list(scope.establishmentId, scope.academicYearId, classId).subscribe({
        next: rooms => {
          const enabled = rooms.filter(room => room.enabled);
          this.rooms.set(enabled);
          if (enabled.length === 1) this.classroomId.set(enabled[0].id);
        },
        error: (error: unknown) => this.error.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected retry(): void { this.attempt.update(value => value + 1); }
  protected open(tab: GradeTab): void { if (this.pending.confirmLeave(() => this.tab.set(tab))) this.tab.set(tab); }

  protected selectClass(value: string, field: HTMLSelectElement): void {
    if (!this.pending.confirmLeave(() => this.classId.set(value))) { field.value = this.classId(); return; }
    this.classId.set(value);
  }

  protected selectRoom(value: string, field: HTMLSelectElement): void {
    if (!this.pending.confirmLeave(() => this.classroomId.set(value))) { field.value = this.classroomId(); return; }
    this.classroomId.set(value);
  }
}
