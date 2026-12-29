import { Component, computed, inject, signal } from '@angular/core';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { SchoolYearRolloverComponent } from '../school-year-rollover/school-year-rollover.component';
import { Router } from '@angular/router';
import { AcademicYear } from '../../../models/academic-year/academic-year.model';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AcademicPeriodListComponent } from '../academic-period-list/academic-period-list.component';
import { AcademicYearSettingsComponent } from '../academic-year-settings/academic-year-settings.component';

@Component({
  selector: 'app-academic-year-calendar',
  imports: [AcademicYearSettingsComponent, AcademicPeriodListComponent, DialogComponent, SchoolYearRolloverComponent],
  templateUrl: './academic-year-calendar.component.html',
  styleUrl: './academic-year-calendar.component.css'
})
export class AcademicYearCalendarComponent {
  private readonly router = inject(Router);
  private readonly workspaceContext = inject(WorkspaceContextService);

  private readonly access = inject(WorkspaceAccessService);
  protected readonly rolloverOpen = signal(false);
  protected readonly rolloverBusy = signal(false);

  protected readonly workspace = this.workspaceContext.current;
  protected readonly year = this.workspaceContext.academicYear;

  protected readonly canRollover = computed(() => this.access.hasPermission('can_school_year_rollover', this.year()?.establishmentId));

  protected onYearUpdated(year: AcademicYear): void {
    this.workspaceContext.academicYears.update((years) => years.map((item) => item.id === year.id ? year : item));
    this.workspaceContext.selectAcademicYear(year);
  }

  protected onYearArchived(): void {
    const establishmentId = this.workspace()?.establishmentId;
    const archivedId = this.year()?.id;
    this.workspaceContext.academicYears.update((years) => years.filter((item) => item.id !== archivedId));
    this.workspaceContext.clearAcademicYear();
    void this.router.navigate(['/establishments', establishmentId]);
  }
}
