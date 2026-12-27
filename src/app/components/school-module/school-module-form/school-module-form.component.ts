import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SCHOOL_MODULES, SchoolModule, SchoolModules } from '../../../models/school-module/school-module.model';
import { SchoolModuleService } from '../../../service/school-module-service/school-module.service';
import { apiError } from '../../../shared/api-error';

/** Règle les modules d'une ou plusieurs écoles ; seuls les modules modifiés sont envoyés. */
@Component({
  selector: 'app-school-module-form',
  imports: [FormsModule],
  templateUrl: './school-module-form.component.html',
  styleUrl: './school-module-form.component.css'
})
export class SchoolModuleFormComponent {
  private readonly api = inject(SchoolModuleService);
  private readonly destroyRef = inject(DestroyRef);
  readonly schools = input.required<SchoolModules[]>();
  readonly saved = output<void>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly choices = signal<ReadonlyMap<SchoolModule, boolean>>(new Map());

  protected readonly rows = computed(() => {
    const total = this.schools().length;
    return SCHOOL_MODULES.map(module => {
      const states = this.schools().map(school => school.modules.find(state => state.module === module.code));
      const enabled = states.filter(state => state?.enabled).length;
      const unlicensed = states.filter(state => !state?.licensed).length;
      const choice = this.choices().get(module.code);
      return {
        ...module, total, enabled, unlicensed,
        checked: choice ?? enabled === total,
        mixed: choice === undefined && enabled > 0 && enabled < total,
        changed: choice !== undefined && enabled !== (choice ? total : 0)
      };
    });
  });
  protected readonly changes = computed(() => this.rows().filter(row => row.changed));

  protected toggle(module: SchoolModule, enabled: boolean): void {
    this.choices.update(choices => new Map(choices).set(module, enabled));
  }

  protected save(): void {
    const changes = this.changes();
    if (this.saving() || !changes.length) return;
    this.setSaving(true);
    this.error.set(null);
    this.api.update({
      establishmentIds: this.schools().map(school => school.establishmentId),
      enabledModules: changes.filter(row => row.checked).map(row => row.code),
      disabledModules: changes.filter(row => !row.checked).map(row => row.code)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.setSaving(false); this.saved.emit(); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
