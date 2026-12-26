import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Announcement, AnnouncementRequest } from '../../../models/communication/announcement.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { apiError } from '../../../shared/api-error';
import { deviceTimeZoneHint, toInstant, toLocalInput } from '../../../shared/local-date-time';
import { subscriptionError } from '../../../shared/subscription-error';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';

type Target = 'ALL' | 'STAFF' | 'GUARDIANS' | 'CLASSES';

/** Création ou modification d'un brouillon d'annonce. */
@Component({
  selector: 'app-announcement-form',
  imports: [FormsModule],
  templateUrl: './announcement-form.component.html',
  styleUrl: './announcement-form.component.css'
})
export class AnnouncementFormComponent {
  private readonly api = inject(AnnouncementService);
  private readonly years = inject(AcademicYearService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly announcement = input<Announcement | null>(null);
  readonly saved = output<Announcement>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();

  protected readonly timeZoneHint = deviceTimeZoneHint();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly target = signal<Target>('ALL');
  protected readonly academicYears = computed(() => this.context.academicYears().filter(year => year.establishmentId === this.establishmentId() && year.enabled));
  /** Cibler des classes demande de pouvoir lire les années et les classes. */
  protected readonly canTargetClasses = computed(() => this.target() === 'CLASSES' ||
    (this.academicYears().length > 0 && this.access.hasPermission('can_school_class_read', this.establishmentId())));
  protected readonly yearId = signal('');
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly classesLoading = signal(false);
  protected readonly classesError = signal<string | null>(null);
  protected readonly classIds = signal<ReadonlySet<string>>(new Set());
  protected title = '';
  protected body = '';
  protected expiresAt = '';
  private classRequest: Subscription | null = null;

  constructor() {
    effect(() => {
      const item = this.announcement();
      untracked(() => this.fill(item));
    });
  }

  protected selectTarget(target: Target): void {
    this.target.set(target);
    if (target === 'CLASSES' && !this.yearId()) this.selectYear(this.context.academicYear()?.id ?? this.academicYears()[0]?.id ?? '');
  }

  protected selectYear(id: string): void {
    this.yearId.set(id);
    this.classIds.set(new Set());
    this.loadClasses();
  }

  protected loadClasses(): void {
    this.classRequest?.unsubscribe();
    this.classes.set([]);
    this.classesError.set(null);
    if (!this.yearId()) return;
    this.classesLoading.set(true);
    this.classRequest = this.years.getClasses(this.establishmentId(), this.yearId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: classes => { this.classes.set(classes.filter(item => item.enabled)); this.classesLoading.set(false); },
      error: (error: unknown) => { this.classesError.set(apiError(error)); this.classesLoading.set(false); }
    });
  }

  protected toggleClass(id: string, checked: boolean): void {
    this.classIds.update(current => {
      const next = new Set(current);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  }

  protected save(): void {
    const item = this.announcement();
    const permission = item ? 'can_announcement_update' : 'can_announcement_create';
    if (this.saving() || !this.access.hasPermission(permission, this.establishmentId())) return;
    const title = this.title.trim();
    const body = this.body.trim();
    const classes = this.target() === 'CLASSES';
    if (!title || !body) { this.error.set('Renseignez un titre et un texte.'); return; }
    if (classes && !this.classIds().size) { this.error.set('Choisissez au moins une classe.'); return; }
    const expiresAt = this.expiresAt ? toInstant(this.expiresAt) : null;
    if (this.expiresAt && (!expiresAt || Date.parse(expiresAt) <= Date.now())) { this.error.set('La date de fin d’affichage doit être dans le futur.'); return; }
    const request: AnnouncementRequest = {
      title, body, expiresAt, ...(item?.expiresAt && !expiresAt ? { clearExpiresAt: true as const } : {}),
      audience: this.target() === 'CLASSES' ? 'GUARDIANS' : this.target() as Exclude<Target, 'CLASSES'>,
      academicYearId: classes ? this.yearId() : null,
      schoolClassIds: classes ? [...this.classIds()] : []
    };
    this.setSaving(true);
    this.error.set(null);
    this.api.save(this.establishmentId(), request, item?.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => { this.setSaving(false); this.saved.emit(saved); },
      error: (error: unknown) => {
        this.setSaving(false);
        this.error.set(item && !subscriptionError(error) && error instanceof HttpErrorResponse && error.status === 409
          ? 'Cette annonce n’est plus un brouillon : elle ne peut plus être modifiée.' : apiError(error));
      }
    });
  }

  private fill(item: Announcement | null): void {
    this.title = item?.title ?? '';
    this.body = item?.body ?? '';
    this.expiresAt = toLocalInput(item?.expiresAt);
    this.target.set(item?.schoolClassIds.length ? 'CLASSES' : item?.audience ?? 'ALL');
    this.yearId.set(item?.academicYearId ?? '');
    this.classIds.set(new Set(item?.schoolClassIds));
    if (this.target() === 'CLASSES') this.loadClasses();
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
