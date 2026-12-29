import { computed, inject, Injectable } from '@angular/core';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../../shared/workspace-context.service';
import { CommunicationSummaryService } from '../communication-summary-service/communication-summary.service';
import { StaffReviewAlertService } from '../staff-review-alert-service/staff-review-alert.service';
import { PaymentChangeAlertService } from '../payment-change-alert-service/payment-change-alert.service';

export interface PendingNotification { id: 'messages' | 'payment-changes' | 'admissions' | 'justifications'; text: string; badge: string; link: string[] }

/** Réunit sous la cloche les annonces, les messages non lus et tout ce qui attend une décision. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly communication = inject(CommunicationSummaryService);
  private readonly paymentChanges = inject(PaymentChangeAlertService);
  private readonly reviews = inject(StaffReviewAlertService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);

  /** Boîte de l'école ouverte, sinon d'une école autorisée, sinon espace parent. */
  private readonly messagesLink = computed<string[] | null>(() => {
    const school = [this.context.current()?.establishmentId, ...Object.keys(this.access.establishmentPermissions?.() ?? {})]
      .find(id => !!id && this.access.hasPermission('can_conversation_read', id));
    if (school) return ['/establishments', school, 'conversations'];
    return this.access.has('can_guardian_read_children') ? ['/parent/messages'] : null;
  });
  private readonly messages = computed(() => this.messagesLink() ? this.communication.summary()?.unreadMessages ?? 0 : 0);
  private readonly changes = computed(() => this.paymentChanges.school() ? this.paymentChanges.count() : 0);

  readonly count = computed(() => (this.communication.summary()?.unreadAnnouncements ?? 0) + this.messages() + this.changes() + this.reviews.admissions() + this.reviews.justifications());

  /** Notifications qui renvoient vers une autre page ; les annonces se lisent sur place. */
  readonly pending = computed<PendingNotification[]>(() => {
    const items: PendingNotification[] = [];
    const messages = this.messages();
    const link = this.messagesLink();
    if (messages && link) items.push({ id: 'messages', text: messages > 1 ? `Vous avez ${messages} messages non lus.` : 'Vous avez un message non lu.', badge: 'Non lue', link });
    const changes = this.changes();
    const school = this.paymentChanges.school();
    if (changes && school) items.push({ id: 'payment-changes', text: changes > 1 ? `${changes} demandes de la caisse attendent votre validation.` : 'Une demande de la caisse attend votre validation.', badge: 'À valider', link: ['/establishments', school, 'payment-changes'] });
    const admissions = this.reviews.admissions();
    const reviewed = this.reviews.school();
    if (admissions && reviewed) items.push({ id: 'admissions', text: admissions > 1 ? `${admissions} demandes d’admission à examiner.` : 'Une demande d’admission à examiner.', badge: 'À traiter', link: ['/establishments', reviewed, 'admissions'] });
    const justifications = this.reviews.justifications();
    const year = this.reviews.year();
    if (justifications && reviewed && year) items.push({ id: 'justifications', text: justifications > 1 ? `${justifications} justifications d’absence à examiner.` : 'Une justification d’absence à examiner.', badge: 'À traiter', link: ['/establishments', reviewed, 'school-years', year, 'attendance', 'justifications'] });
    return items;
  });

  refresh(): void {
    this.communication.refresh();
    this.paymentChanges.refresh();
    this.reviews.refresh();
  }
}
