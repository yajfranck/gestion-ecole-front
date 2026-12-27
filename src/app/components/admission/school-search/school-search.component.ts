import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { AdmissionDetail, AdmissionSchool, AdmissionSchoolDetail } from '../../../models/admission/admission.model';
import { EstablishmentType } from '../../../models/establishment/establishment.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { admissionError } from '../../../shared/admission-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ESTABLISHMENT_TYPE_GROUPS, formatEstablishmentTypes } from '../../../shared/establishment-type';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { AdmissionFormComponent } from '../admission-form/admission-form.component';

/** Écoles qui reçoivent des demandes, cherchées par type, nom ou ville. */
@Component({
  selector: 'app-school-search',
  imports: [FormsModule, DialogComponent, PaginationComponent, AdmissionFormComponent],
  templateUrl: './school-search.component.html',
  styleUrl: './school-search.component.css'
})
export class SchoolSearchComponent {
  private readonly api = inject(AdmissionService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly access = inject(WorkspaceAccessService);
  protected readonly type = signal<EstablishmentType | ''>('');
  protected readonly search = signal('');
  protected readonly groups = ESTABLISHMENT_TYPE_GROUPS;
  protected readonly typeLabels = formatEstablishmentTypes;
  protected readonly pages = serverPages({
    scope: () => 'schools',
    filters: () => ({ type: this.type(), search: this.search().trim() }),
    load: (filters, page) => this.api.schools(filters.type, filters.search, page)
  });
  protected readonly error = computed(() => this.pages.error() ? admissionError(this.pages.error()) : null);
  protected readonly canRequest = computed(() => this.access.has('can_guardian_admission_write'));
  protected readonly opening = signal<string | null>(null);
  protected readonly selected = signal<AdmissionSchoolDetail | null>(null);
  protected readonly busy = signal(false);

  protected open(school: AdmissionSchool): void {
    if (this.opening()) return;
    this.opening.set(school.id);
    this.api.school(school.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => { this.opening.set(null); this.selected.set(detail); },
      error: (error: unknown) => { this.opening.set(null); this.toast.error(admissionError(error)); this.pages.reload(); }
    });
  }

  protected created(detail: AdmissionDetail): void {
    this.selected.set(null);
    this.toast.success('Demande enregistrée. Ajoutez les pièces puis envoyez-la.');
    void this.router.navigate(['/parent/admissions', detail.request.id]);
  }
}
