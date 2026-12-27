import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { AdmissionDocumentType, AdmissionFile } from '../../../models/admission/admission.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { admissionError } from '../../../shared/admission-error';

interface PieceRow extends AdmissionDocumentType { key: number }

/** Pièces demandées à un nouvel élève et ouverture des demandes. */
@Component({
  selector: 'app-admission-settings',
  imports: [FormsModule],
  templateUrl: './admission-settings.component.html',
  styleUrl: './admission-settings.component.css'
})
export class AdmissionSettingsComponent {
  private readonly api = inject(AdmissionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  protected readonly maxPieces = 20;
  protected readonly canUpdate = computed(() => this.access.hasPermission('can_admission_settings_update', this.establishmentId()));
  protected readonly loaded = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<PieceRow[]>([]);
  protected open = false;
  protected instructions = '';
  private nextKey = 0;
  private request?: Subscription;

  constructor() {
    effect(() => { this.establishmentId(); untracked(() => this.load()); });
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.loaded.set(false);
    this.error.set(null);
    this.request = this.api.file(this.establishmentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: file => this.show(file),
      error: (error: unknown) => this.error.set(admissionError(error))
    });
  }

  protected add(): void {
    this.rows.update(rows => [...rows, { key: this.nextKey++, id: null, label: '', instructions: '', required: true }]);
  }

  protected remove(key: number): void { this.rows.update(rows => rows.filter(row => row.key !== key)); }

  protected save(): void {
    if (this.saving() || !this.canUpdate()) return;
    const documentTypes = this.rows().map(({ id, label, instructions, required }) => ({ id, label: label.trim(), instructions: instructions?.trim() || null, required }));
    const labels = documentTypes.map(type => type.label.toLowerCase());
    const invalid = labels.some(label => !label) ? 'Donnez un nom à chaque pièce.'
      : new Set(labels).size < labels.length ? 'Deux pièces portent le même nom.'
        : this.open && !labels.length ? 'Ajoutez au moins une pièce avant d’ouvrir les demandes.' : null;
    this.error.set(invalid);
    if (invalid) return;
    this.saving.set(true);
    this.api.saveFile(this.establishmentId(), { open: this.open, instructions: this.instructions.trim() || null, documentTypes }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: file => { this.saving.set(false); this.show(file); this.toast.success(file.open ? 'Dossier enregistré. Les parents peuvent envoyer leurs demandes.' : 'Dossier enregistré. Les demandes sont fermées.'); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(admissionError(error)); }
    });
  }

  private show(file: AdmissionFile): void {
    this.open = file.open;
    this.instructions = file.instructions ?? '';
    this.rows.set(file.documentTypes.map(type => ({ ...type, instructions: type.instructions ?? '', key: this.nextKey++ })));
    this.loaded.set(true);
  }
}
