import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ReceivedAnnouncement } from '../../../models/communication/announcement.model';
import { Page } from '../../../models/page/page.model';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService } from '../../../service/notification-service/notification.service';
import { apiError } from '../../../shared/api-error';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';

/** Notifications du compte connecté, personnel comme parent : annonces reçues, messages et demandes à valider. */
@Component({
  selector: 'app-my-announcements',
  imports: [DatePipe, PaginationComponent, RouterLink],
  templateUrl: './my-announcements.component.html',
  styleUrl: './my-announcements.component.css'
})
export class MyAnnouncementsComponent {
  private readonly api = inject(AnnouncementService);
  private readonly summary = inject(CommunicationSummaryService);
  protected readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly unreadOnly = signal(false);
  protected readonly page = signal<Page<ReceivedAnnouncement> | null>(null);
  protected readonly openId = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly marking = new Set<string>();
  private request: Subscription | null = null;

  constructor() { this.load(); }

  protected refresh(): void {
    this.load(this.page()?.page);
    this.notifications.refresh();
  }

  protected filter(unreadOnly: boolean): void {
    if (this.unreadOnly() === unreadOnly) return;
    this.unreadOnly.set(unreadOnly);
    this.load();
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.openId.set(null);
    this.request = this.api.received(this.unreadOnly(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  /** Déplier une annonce la marque comme lue, une seule fois. */
  protected toggle(item: ReceivedAnnouncement): void {
    if (this.openId() === item.id) { this.openId.set(null); return; }
    this.openId.set(item.id);
    if (item.read || this.marking.has(item.id)) return;
    this.marking.add(item.id);
    this.api.markRead(item.id).subscribe({
      next: () => {
        this.marking.delete(item.id);
        this.page.update(page => page && { ...page, content: page.content.map(entry => entry.id === item.id ? { ...entry, read: true } : entry) });
        this.summary.refresh();
      },
      error: () => this.marking.delete(item.id)
    });
  }
}
