import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { switchMap, take, takeWhile, timer } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import {
  STUDENT_IMPORT_COLUMNS,
  STUDENT_IMPORT_ERRORS,
  STUDENT_IMPORT_FAILURES,
  STUDENT_IMPORT_MAX_BYTES,
  STUDENT_IMPORT_MAX_ROWS,
  STUDENT_IMPORT_POLL_MS,
  STUDENT_IMPORT_STATUSES,
  type StudentImport
} from '../../../models/student/student-import.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { StudentImportService } from '../../../service/student-import-service/student-import.service';
import { DeferralApprovalComponent } from '../../../shared/deferral-approval/deferral-approval.component';
import { apiError } from '../../../shared/api-error';

/** Les permissions sont exigées ensemble par le backend : l'import crée élèves, inscriptions et liens tuteurs. */
const IMPORT_PERMISSIONS = ['can_student_import', 'can_student_create', 'can_enrollment_create', 'can_guardian_link'];
/** Garde-fou : au-delà, le suivi s'arrête et invite à recharger plutôt que d'interroger sans fin. */
const MAX_POLLS = 150;

@Component({
  selector: 'app-academic-year-student-import',
  imports: [PaginationComponent, DecimalPipe, DeferralApprovalComponent],
  templateUrl: './academic-year-student-import.component.html',
  styleUrl: './academic-year-student-import.component.css'
})
export class AcademicYearStudentImportComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StudentImportService);
  private readonly download = inject(FileDownloadService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);

  protected readonly establishmentId = signal('');
  protected readonly academicYearId = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly submitting = signal(false);
  protected readonly result = signal<StudentImport | null>(null);
  protected readonly errorPages = paginate(() => this.result()?.errors ?? [], this.result);
  protected readonly error = signal<string | null>(null);
  protected readonly timedOut = signal(false);

  protected readonly deferralReason = signal('');
  protected readonly canApproveDeferral = computed(() => this.access.hasPermission('can_payment_schedule_override', this.establishmentId()));

  protected readonly columns = STUDENT_IMPORT_COLUMNS;
  protected readonly maxRows = STUDENT_IMPORT_MAX_ROWS;
  protected readonly maxBytes = STUDENT_IMPORT_MAX_BYTES;
  protected readonly statuses = STUDENT_IMPORT_STATUSES;
  protected readonly failures = STUDENT_IMPORT_FAILURES;
  protected readonly errorLabels = STUDENT_IMPORT_ERRORS;

  protected readonly allowed = computed(() => this.access.hasAllPermissions(IMPORT_PERMISSIONS, this.establishmentId()));
  protected readonly running = computed(() => {
    const status = this.result()?.status;
    return status === 'PENDING' || status === 'PROCESSING';
  });
  protected readonly busy = computed(() => this.submitting() || this.running());

  ngOnInit(): void {
    const params = this.route.snapshot.paramMap;
    this.establishmentId.set(params.get('establishmentId') ?? '');
    this.academicYearId.set(params.get('academicYearId') ?? '');
  }

  protected chooseFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.result.set(null);
    this.timedOut.set(false);
    this.error.set(null);
    if (file && file.size > this.maxBytes) {
      // Contrôle d'écran seulement : le serveur reste seul juge de la taille et du contenu.
      this.file.set(null);
      input.value = '';
      this.error.set('Ce fichier dépasse 1 Mo. Découpez-le en plusieurs envois de 500 élèves maximum.');
      return;
    }
    this.file.set(file);
  }

  protected submit(): void {
    const file = this.file();
    if (!file || this.busy() || !this.allowed()) return;
    this.submitting.set(true);
    this.error.set(null);
    this.timedOut.set(false);
    this.api.submit(this.establishmentId(), this.academicYearId(), file, this.canApproveDeferral() ? this.deferralReason().trim() : '')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (accepted) => {
          this.submitting.set(false);
          this.result.set(accepted);
          this.follow(accepted.id);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.error.set(apiError(error));
        }
      });
  }

  /** Suivi par l'`id` du corps : l'en-tête `Location` n'est pas lisible entre origines. */
  private follow(importId: string): void {
    timer(STUDENT_IMPORT_POLL_MS, STUDENT_IMPORT_POLL_MS).pipe(
      take(MAX_POLLS),
      switchMap(() => this.api.get(this.establishmentId(), this.academicYearId(), importId)),
      takeWhile((state) => state.status === 'PENDING' || state.status === 'PROCESSING', true),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (state) => this.result.set(state),
      error: (error: unknown) => this.error.set(apiError(error)),
      complete: () => { if (this.running()) this.timedOut.set(true); }
    });
  }

  protected reset(): void {
    if (this.busy()) return;
    this.file.set(null);
    this.deferralReason.set('');
    this.result.set(null);
    this.error.set(null);
    this.timedOut.set(false);
  }

  /** Modèle vide aux colonnes exactes, pour éviter un en-tête refusé. */
  protected downloadTemplate(): void {
    const header = this.columns.map((column) => column.name).join(';');
    const example = 'Exemple;Ada;05/03/2015;Sixième A;Exemple;Hélène;Mère;helene@example.org';
    this.download.save(new Blob([`﻿${header}\n${example}\n`], { type: 'text/csv;charset=utf-8' }), 'modele-import-eleves.csv');
  }
}
