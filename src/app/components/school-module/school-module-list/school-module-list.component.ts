import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, EMPTY } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { MAX_SCHOOLS_PER_UPDATE, SCHOOL_MODULES, SchoolModules } from '../../../models/school-module/school-module.model';
import { SchoolModuleService } from '../../../service/school-module-service/school-module.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { SchoolModuleFormComponent } from '../school-module-form/school-module-form.component';

/** Activation des modules par école, pour une ou plusieurs écoles à la fois. */
@Component({
  selector: 'app-school-module-list',
  imports: [FormsModule, DialogComponent, PaginationComponent, TableActionDirective, TableActionsComponent, SchoolModuleFormComponent],
  templateUrl: './school-module-list.component.html',
  styleUrl: './school-module-list.component.css'
})
export class SchoolModuleListComponent {
  private readonly api = inject(SchoolModuleService);
  private readonly auth = inject(AuthService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly search = signal('');
  protected readonly pages = serverPages({
    scope: () => 'platform',
    filters: () => ({ search: this.search().trim() }),
    load: (filters, page) => this.api.list(filters.search, page)
  });
  protected readonly error = computed(() => this.pages.error() ? apiError(this.pages.error()) : null);
  protected readonly canUpdate = computed(() => this.access.hasPlatformPermission('can_establishment_module_update'));
  /** Conservée d'une page et d'une recherche à l'autre. */
  protected readonly selection = signal<ReadonlyMap<string, SchoolModules>>(new Map());
  protected readonly selectedOnPage = computed(() => this.pages.rows().filter(row => this.selection().has(row.establishmentId)).length);
  protected readonly tooMany = computed(() => this.selection().size > MAX_SCHOOLS_PER_UPDATE);
  protected readonly max = MAX_SCHOOLS_PER_UPDATE;
  protected readonly editing = signal<SchoolModules[] | null>(null);
  protected readonly busy = signal(false);

  protected disabledLabels(school: SchoolModules): string[] {
    return SCHOOL_MODULES.filter(module => school.modules.some(state => state.module === module.code && !state.enabled)).map(module => module.label);
  }

  protected select(schools: readonly SchoolModules[], selected: boolean): void {
    this.selection.update(current => {
      const next = new Map(current);
      for (const school of schools) {
        if (selected) next.set(school.establishmentId, school); else next.delete(school.establishmentId);
      }
      return next;
    });
  }

  protected clearSelection(): void { this.selection.set(new Map()); }

  protected editSelection(): void {
    if (this.selection().size && !this.tooMany()) this.editing.set([...this.selection().values()]);
  }

  protected onSaved(): void {
    const count = this.editing()?.length ?? 0;
    this.editing.set(null);
    this.clearSelection();
    this.toast.success(count > 1 ? `Modules mis à jour pour ${count} écoles.` : 'Modules de l’école mis à jour.');
    this.pages.reload();
    // Les menus de ce compte suivent aussitôt ; en cas d'échec, ils suivront au prochain renouvellement de session.
    this.auth.refreshSession().pipe(catchError(() => EMPTY), takeUntilDestroyed(this.destroyRef)).subscribe();
  }
}
