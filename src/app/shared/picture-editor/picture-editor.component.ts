import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, from, Subscription, switchMap } from 'rxjs';
import { PictureService } from '../../service/picture-service/picture.service';
import { ToastService } from '../../service/toast-service/toast.service';
import { apiError, apiErrorCode } from '../api-error';
import { ConfirmationDialogService } from '../confirmation-dialog/confirmation-dialog.service';

const INVALID_PICTURE = 'Choisissez une image PNG ou JPEG lisible.';

@Component({
  selector: 'app-picture-editor',
  templateUrl: './picture-editor.component.html'
})
export class PictureEditorComponent {
  private readonly api = inject(PictureService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  /** Chemin de l'image sous l'API. */
  readonly path = input.required<string>();
  /** « Logo » ou « Photo ». */
  readonly label = input.required<'Logo' | 'Photo'>();
  readonly description = input.required<string>();
  readonly editable = input(false);
  protected readonly source = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private request?: Subscription;

  constructor() {
    effect(() => { this.path(); untracked(() => this.load()); });
    this.destroyRef.onDestroy(() => this.show(null));
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.show(null);
    this.error.set(null);
    this.loading.set(true);
    this.request = this.api.getPicture(this.path()).pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: picture => this.show(picture),
      error: (error: unknown) => this.error.set(apiError(error))
    });
  }

  protected choose(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file || this.saving() || !this.editable()) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) { this.error.set(INVALID_PICTURE); return; }
    const path = this.path();
    this.saving.set(true);
    this.error.set(null);
    from(this.api.shrink(file)).pipe(switchMap(picture => this.api.savePicture(path, picture)),
      finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.toast.success(`${this.label()} enregistré${this.feminine() ? 'e' : ''}.`); this.load(); },
      error: (error: unknown) => this.error.set(apiErrorCode(error) === 'INVALID_PICTURE' || error instanceof DOMException ? INVALID_PICTURE : apiError(error))
    });
  }

  protected remove(): void {
    const path = this.path();
    this.confirmation.confirm(`Retirer ${this.feminine() ? 'la' : 'le'} ${this.label().toLowerCase()} ?`, () => {
      this.saving.set(true);
      this.api.deletePicture(path).pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.show(null),
        error: (error: unknown) => this.error.set(apiError(error))
      });
    });
  }

  private feminine(): boolean { return this.label() === 'Photo'; }

  private show(picture: Blob | null): void {
    const previous = this.source();
    if (previous) URL.revokeObjectURL(previous);
    this.source.set(picture ? URL.createObjectURL(picture) : null);
  }
}
