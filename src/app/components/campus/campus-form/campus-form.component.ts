import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Campus, CampusRequest } from '../../../models/campus/campus.model';
import { CampusService } from '../../../service/campus-service/campus.service';
import { apiError } from '../../../shared/api-error';

/** Création d'un campus, ou modification de celui fourni. */
@Component({
  selector: 'app-campus-form',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campus-form.component.html',
  styleUrl: './campus-form.component.css'
})
export class CampusFormComponent implements OnInit {
  private readonly api = inject(CampusService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly campus = input<Campus | null>(null);
  readonly saved = output<Campus>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected value: Required<CampusRequest> = { code: '', name: '', address: '', city: '', phone: '' };

  ngOnInit(): void {
    const campus = this.campus();
    if (campus) this.value = { code: campus.code, name: campus.name, address: campus.address ?? '', city: campus.city ?? '', phone: campus.phone ?? '' };
  }

  protected save(): void {
    const campus = this.campus();
    const permission = campus ? 'can_campus_update' : 'can_campus_create';
    if (this.saving() || !this.access.hasPermission(permission, this.establishmentId())) return;
    const request: Required<CampusRequest> = {
      code: this.value.code.trim().toUpperCase(), name: this.value.name.trim(),
      address: this.value.address.trim(), city: this.value.city.trim(), phone: this.value.phone.trim()
    };
    if (!request.code || !request.name) { this.error.set('Renseignez le code et le nom du campus.'); return; }
    this.setSaving(true); this.error.set(null);
    const call = campus ? this.api.update(this.establishmentId(), campus.id, request) : this.api.create(this.establishmentId(), request);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.setSaving(false); this.saved.emit(result); },
      error: (error: unknown) => {
        this.setSaving(false);
        this.error.set(error instanceof HttpErrorResponse && error.status === 409 && !error.error?.code
          ? 'Ce code est déjà utilisé, peut-être par un campus archivé. Choisissez-en un autre.' : apiError(error));
      }
    });
  }

  private setSaving(saving: boolean): void { this.saving.set(saving); this.busyChange.emit(saving); }
}
