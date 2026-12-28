import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TechnicalAdmin } from '../../../models/technical-admin/technical-admin.model';
import { TechnicalAdminService } from '../../../service/technical-admin-service/technical-admin.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { TechnicalAdminListComponent } from './technical-admin-list.component';

const SUPER_ADMIN = ['can_technical_admin_read', 'can_technical_admin_create', 'can_technical_admin_update'];

describe('TechnicalAdminListComponent', () => {
  const api = jasmine.createSpyObj('TechnicalAdminService', ['list', 'invite', 'resendInvitation', 'deactivate', 'reactivate']);
  const toast = jasmine.createSpyObj('ToastService', ['success', 'error']);
  const confirmation = jasmine.createSpyObj('ConfirmationDialogService', ['confirm']);
  const admin = (id: string, change: Partial<TechnicalAdmin> = {}): TechnicalAdmin => ({
    id, firstName: 'Awa', lastName: `Ndiaye ${id}`, email: `${id}@example.org`, status: 'ACTIVE', activated: true,
    invitationExpiresAt: null, createdAt: '2026-01-01T00:00:00Z', ...change
  });
  const invited = (id: string, expires: string | null) => admin(id, { status: 'INVITED', activated: false, invitationExpiresAt: expires });

  async function create(admins: TechnicalAdmin[], permissions = SUPER_ADMIN) {
    for (const spy of [...Object.values(api), ...Object.values(toast), ...Object.values(confirmation)] as jasmine.Spy[]) spy.calls.reset();
    api.list.and.returnValue(of(admins));
    confirmation.confirm.and.callFake((_: string, accept: () => void) => accept());
    TestBed.configureTestingModule({ imports: [TechnicalAdminListComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], permissions, true),
      { provide: TechnicalAdminService, useValue: api }, { provide: ToastService, useValue: toast }, { provide: ConfirmationDialogService, useValue: confirmation }] });
    const fixture = TestBed.createComponent(TechnicalAdminListComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const actions = (row: number) => [...root.querySelectorAll('tbody tr')[row].querySelectorAll<HTMLButtonElement>('[role="menu"] button')];
    return { fixture, component: fixture.componentInstance, root, actions, labels: (row: number) => actions(row).map(button => button.textContent?.trim()) };
  }

  it('affiche l’état de chacun et les seules actions possibles', async () => {
    const { root, labels } = await create([admin('a'), invited('b', '2999-01-01T00:00:00Z'), invited('c', '2020-01-01T00:00:00Z'), invited('d', null), admin('e', { status: 'DISABLED' })]);
    const rows = [...root.querySelectorAll('tbody tr')].map(row => row.textContent);
    expect(rows[0]).toContain('Actif');
    expect(rows[1]).toContain('Invitation envoyée');
    expect(rows[2]).toContain('Invitation à renvoyer');
    expect(rows[3]).toContain('Invitation à renvoyer');
    expect(rows[4]).toContain('Désactivé');
    expect(labels(0)).toEqual(['Désactiver']);
    expect(labels(1)).toEqual(['Renvoyer l’invitation', 'Désactiver']);
    expect(labels(4)).toEqual(['Réactiver']);
  });

  it('n’offre que la consultation à un administrateur technique', async () => {
    const { root } = await create([admin('a')], ['can_technical_admin_read']);
    expect(root.textContent).toContain('a@example.org');
    expect(root.textContent).not.toContain('Inviter un administrateur');
    expect(root.querySelector('app-table-actions')).toBeNull();
  });

  it('confirme puis exécute chaque action et relit la liste', async () => {
    const { actions } = await create([invited('b', null), admin('e', { status: 'DISABLED' })]);
    api.resendInvitation.and.returnValue(of({}));
    api.deactivate.and.returnValue(of(undefined));
    api.reactivate.and.returnValue(of(undefined));
    actions(0)[0].click();
    actions(0)[1].click();
    actions(1)[0].click();
    expect(api.resendInvitation).toHaveBeenCalledOnceWith('b');
    expect(api.deactivate).toHaveBeenCalledOnceWith('b');
    expect(api.reactivate).toHaveBeenCalledOnceWith('e');
    expect(confirmation.confirm).toHaveBeenCalledTimes(3);
    expect(api.list).toHaveBeenCalledTimes(4);
  });

  it('ferme le formulaire et signale un e-mail non parti', async () => {
    const { fixture, component, root } = await create([]);
    expect(root.textContent).toContain('Aucun administrateur technique');
    root.querySelector<HTMLButtonElement>('.page-header button')!.click();
    await fixture.whenStable();
    expect(component['creating']()).toBeTrue();
    component['onSaved']('awa@example.org');
    expect(toast.success).toHaveBeenCalledOnceWith('Invitation envoyée à awa@example.org.');
    component['onSaved'](null);
    expect(toast.error.calls.mostRecent().args[0]).toContain('Renvoyez l’invitation');
    expect(component['creating']()).toBeFalse();
  });

  it('propose de réessayer après un échec de chargement', async () => {
    const { fixture, component, root } = await create([admin('a')]);
    api.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component['load']();
    await fixture.whenStable();
    expect(root.querySelector('.state-error button')?.textContent).toContain('Réessayer');
  });
});
