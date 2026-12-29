import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { OfflineSave, OfflineStore } from '../../core/offline-store';
import { OfflineSyncService } from '../../service/offline-sync-service/offline-sync.service';
import { ConfirmationDialogService } from '../confirmation-dialog/confirmation-dialog.service';

/** État du réseau et saisies à envoyer ; invisible quand tout est à jour. */
@Component({
  selector: 'app-offline-status',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (offline() || sync.items().length) {
      <section class="mb-4 space-y-3 rounded-lg border border-warning-line bg-warning-soft px-4 py-3 text-sm text-ink-2" aria-label="Travail hors ligne">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div role="status">
            @if (offline()) { <p class="font-semibold text-warning">Serveur injoignable</p><p>L’appel et les notes déjà ouverts restent modifiables. Les données affichées peuvent dater.</p> }
            @if (sync.waiting().length; as count) { <p>{{ count }} saisie(s) à envoyer, gardée(s) sur cet appareil.</p> }
          </div>
          @if (sync.waiting().length) { <button class="btn btn-secondary" type="button" [disabled]="sync.sending()" (click)="sync.flush()">{{ sync.sending() ? 'Envoi…' : 'Envoyer maintenant' }}</button> }
        </div>
        @for (item of sync.items(); track item.key) {
          @if (item.problem; as problem) {
            <div class="space-y-2 border-t border-warning-line pt-3" role="alert">
              <p class="font-semibold text-ink">{{ item.save.label }} <span class="font-normal text-ink-3">· saisi le {{ item.save.savedAt | date: 'dd/MM/yyyy HH:mm' }}</span></p>
              <p>{{ problem.message }}</p>
              @if (problem.differences.length) {
                <ul class="list-disc pl-5">@for (difference of problem.differences; track $index) { <li>{{ difference.name }} — votre saisie : {{ difference.mine }} ; enregistré : {{ difference.server }}</li> }</ul>
              }
              <div class="flex flex-wrap gap-3">
                <button class="btn btn-secondary" type="button" [disabled]="sync.sending()" (click)="sync.replace(item.key)">{{ problem.rebased ? 'Remplacer par ma saisie' : 'Réessayer' }}</button>
                <button class="btn btn-secondary" type="button" [disabled]="sync.sending()" (click)="discard(item.save)">Abandonner ma saisie</button>
              </div>
            </div>
          }
        }
      </section>
    }`
})
export class OfflineStatusComponent {
  private readonly store = inject(OfflineStore);
  private readonly access = inject(WorkspaceAccessService);
  /** Les autres comptes n'ont aucun écran utilisable hors ligne. */
  protected readonly offline = computed(() => this.store.offline() && (this.access.has('can_attendance_write') || this.access.has('can_grade_write')));
  protected readonly sync = inject(OfflineSyncService);
  private readonly confirmation = inject(ConfirmationDialogService);

  protected discard(save: OfflineSave): void {
    this.confirmation.confirm(`Abandonner « ${save.label} » ? Cette saisie sera perdue.`, () => this.sync.discard(save), 'Abandonner la saisie');
  }
}
