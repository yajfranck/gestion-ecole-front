import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ADMISSION_STATUS } from '../../../models/admission/admission.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionError } from '../../../shared/admission-error';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';

@Component({
  selector: 'app-parent-admission-list',
  imports: [DatePipe, RouterLink, PaginationComponent],
  templateUrl: './parent-admission-list.component.html',
  styleUrl: './parent-admission-list.component.css'
})
export class ParentAdmissionListComponent {
  private readonly api = inject(AdmissionService);
  protected readonly status = ADMISSION_STATUS;
  protected readonly pages = serverPages({ scope: () => 'mine', filters: () => ({}), load: (_, page) => this.api.listMine(page) });
  protected readonly error = computed(() => this.pages.error() ? admissionError(this.pages.error()) : null);
}
