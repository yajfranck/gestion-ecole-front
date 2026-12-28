import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ADMISSION_STATUS, AdmissionStatus } from '../../../models/admission/admission.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionError } from '../../../shared/admission-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { AdmissionReviewComponent } from '../admission-review/admission-review.component';
import { AdmissionSettingsComponent } from '../admission-settings/admission-settings.component';

/** Demandes reçues par l'école et réglage du dossier demandé. */
@Component({
  selector: 'app-admission-list',
  imports: [DatePipe, FormsModule, DialogComponent, PaginationComponent, TableActionDirective, TableActionsComponent, AdmissionReviewComponent, AdmissionSettingsComponent],
  templateUrl: './admission-list.component.html',
  styleUrl: './admission-list.component.css'
})
export class AdmissionListComponent {
  private readonly api = inject(AdmissionService);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly school = computed(() => this.params()?.get('establishmentId') ?? '');
  protected readonly view = signal<'requests' | 'file'>('requests');
  protected readonly status = signal<AdmissionStatus | ''>('');
  protected readonly search = signal('');
  protected readonly labels = ADMISSION_STATUS;
  protected readonly statuses: AdmissionStatus[] = ['SUBMITTED', 'CHANGES_REQUESTED', 'AWAITING_PAYMENT', 'INVITED', 'JOINED', 'REJECTED'];
  protected readonly pages = serverPages({
    scope: () => this.school() || null,
    filters: () => ({ status: this.status(), search: this.search().trim() }),
    load: (filters, page) => this.api.list(this.school(), filters.status, filters.search, page)
  });
  protected readonly error = computed(() => this.pages.error() ? admissionError(this.pages.error()) : null);
  protected readonly opened = signal<string | null>(null);
  protected readonly busy = signal(false);
}
