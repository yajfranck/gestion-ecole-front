import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import type { PaymentNotification } from '../../../models/payment-schedule/payment-schedule.model';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService } from '../../../service/notification-service/notification.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { FeedEntry, FeedSource } from './feed-source';

const TOAST_TONES = { success: 'status-success', error: 'status-danger', warning: 'status-warning', info: 'status-info' } as const;

/** Une seule liste, par date : annonces, alertes de paiement et messages affichés, après ce qui reste à traiter. */
@Component({
  selector: 'app-my-announcements',
  imports: [DatePipe, RouterLink],
  templateUrl: './my-announcements.component.html',
  styleUrl: './my-announcements.component.css'
})
export class MyAnnouncementsComponent {
  private readonly api = inject(AnnouncementService);
  private readonly payments = inject(PaymentScheduleService);
  private readonly summary = inject(CommunicationSummaryService);
  protected readonly notifications = inject(NotificationService);
  private readonly toast = inject(ToastService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);
  /** École ouverte, sinon la première dont le compte suit les échéances. */
  private readonly paymentSchool = computed(() => [this.context.current()?.establishmentId, ...Object.keys(this.access.establishmentPermissions() ?? {})]
    .find(id => !!id && this.access.hasPermission('can_payment_schedule_read', id)) ?? null);
  private readonly parent = computed(() => this.access.has('can_guardian_read_children'));
  protected readonly unreadOnly = signal(false);
  protected readonly openId = signal<string | null>(null);
  private readonly sources = signal<readonly FeedSource[]>([]);
  private readonly readIds = signal<ReadonlySet<string>>(new Set());
  private readonly marking = new Set<string>();
  protected readonly loading = computed(() => this.sources().some(source => source.loading()));
  protected readonly errors = computed(() => [...new Set(this.sources().flatMap(source => source.error() ?? []))]);
  protected readonly hasMore = computed(() => this.sources().some(source => source.hasMore()));

  /** Ce qui précède une page non chargée attend « Afficher plus », pour que l'ordre reste exact. */
  protected readonly entries = computed(() => {
    const reached = Math.max(-Infinity, ...this.sources().map(source => source.reachedAt()));
    const toasts = this.unreadOnly() ? [] : this.toast.history().map((item): FeedEntry => ({
      id: `toast-${item.id}`, at: item.shownAt.toISOString(), title: item.message, detail: null, badge: item.title, tone: TOAST_TONES[item.type] }));
    const unique = new Map([...toasts, ...this.sources().flatMap(source => source.entries())].map(entry => [entry.id, entry]));
    return [...unique.values()].filter(entry => Date.parse(entry.at) >= reached).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  });

  constructor() {
    effect(() => { this.paymentSchool(); this.parent(); this.unreadOnly(); untracked(() => this.reload()); });
    // Un message lu ailleurs ne doit plus figurer ici.
    this.notifications.refresh();
    inject(DestroyRef).onDestroy(() => this.sources().forEach(source => source.stop()));
  }

  protected refresh(): void {
    this.reload();
    this.notifications.refresh();
  }

  protected more(): void {
    const failed = this.sources().filter(source => source.error());
    const reached = Math.max(...this.sources().map(source => source.reachedAt()));
    (failed.length ? failed : this.sources().filter(source => source.reachedAt() === reached)).forEach(source => source.load());
  }

  protected unread(entry: FeedEntry): boolean {
    return !!entry.announcement && !entry.announcement.read && !this.readIds().has(entry.announcement.id);
  }

  /** Déplier une annonce la marque comme lue, une seule fois. */
  protected toggle(entry: FeedEntry): void {
    if (this.openId() === entry.id) { this.openId.set(null); return; }
    this.openId.set(entry.id);
    const id = entry.announcement?.id;
    if (!id || !this.unread(entry) || this.marking.has(id)) return;
    this.marking.add(id);
    this.api.markRead(id).subscribe({
      next: () => { this.marking.delete(id); this.readIds.update(ids => new Set(ids).add(id)); this.summary.refresh(); },
      error: () => this.marking.delete(id)
    });
  }

  private reload(): void {
    this.sources().forEach(source => source.stop());
    this.openId.set(null);
    const unreadOnly = this.unreadOnly();
    const sources = [new FeedSource(page => this.api.received(unreadOnly, page).pipe(map(result => ({ last: result.last, entries: result.content.map((item): FeedEntry => ({
      id: `announcement-${item.id}`, at: item.publishedAt, title: item.title, detail: item.establishmentName, badge: null, tone: '', announcement: item })) }))))];
    const school = this.paymentSchool();
    if (!unreadOnly && school) sources.push(this.paymentSource(page => this.payments.notifications(school, page, DEFAULT_PAGE_SIZE)));
    if (!unreadOnly && this.parent()) sources.push(this.paymentSource(page => this.payments.guardianNotifications(page, DEFAULT_PAGE_SIZE)));
    this.sources.set(sources);
    sources.forEach(source => source.load());
  }

  private paymentSource(fetch: (page: number) => Observable<PaymentNotification[]>): FeedSource {
    return new FeedSource(page => fetch(page).pipe(map(items => ({ last: items.length < DEFAULT_PAGE_SIZE, entries: items.map((item): FeedEntry => ({
      id: `payment-${item.id}`, at: item.createdAt, title: item.message, detail: item.studentName ?? null,
      badge: item.kind === 'OVERDUE' ? 'En retard' : 'Échéance à venir', tone: item.kind === 'OVERDUE' ? 'status-danger' : 'status-warning' })) }))));
  }
}
