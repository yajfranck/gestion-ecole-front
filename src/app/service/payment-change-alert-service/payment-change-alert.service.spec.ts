import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../../shared/workspace-context.service';
import { PaymentChangeService } from '../payment-change-service/payment-change.service';
import { ToastService } from '../toast-service/toast.service';
import { PaymentChangeAlertService } from './payment-change-alert.service';

describe('PaymentChangeAlertService', () => {
  function create(reviewed: string[]) {
    const api = jasmine.createSpyObj<PaymentChangeService>('PaymentChangeService', ['pendingCount']);
    api.pendingCount.and.returnValue(of(2));
    const permissions = signal(reviewed);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: PaymentChangeService, useValue: api },
      { provide: WorkspaceAccessService, useValue: { establishmentPermissions: () => Object.fromEntries(permissions().map(id => [id, []])), hasPermission: (_: string, id: string) => permissions().includes(id) } }] });
    const info = spyOn(TestBed.inject(ToastService), 'info');
    const alert = TestBed.inject(PaymentChangeAlertService);
    TestBed.tick();
    return { alert, api, info, permissions };
  }

  it('prévient à la connexion puis seulement quand le nombre augmente', () => {
    const { alert, api, info } = create(['school']);
    expect(alert.count()).toBe(2);
    expect(info).toHaveBeenCalledTimes(1);
    alert.refresh();
    expect(info).toHaveBeenCalledTimes(1);
    api.pendingCount.and.returnValue(of(3)); alert.refresh();
    expect(info).toHaveBeenCalledTimes(2);
    api.pendingCount.and.returnValue(of(1)); alert.refresh();
    expect(info).toHaveBeenCalledTimes(2);
    api.pendingCount.and.returnValue(throwError(() => new Error())); alert.refresh();
    expect(alert.count()).toBe(1);
  });

  it('suit l’école ouverte et ne lit rien sans droit de validation', () => {
    const { alert, api, permissions } = create(['first', 'second']);
    expect(api.pendingCount).toHaveBeenCalledWith('first');
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'second', establishmentName: 'B', academicYearId: null, academicYearName: null });
    TestBed.tick();
    expect(api.pendingCount).toHaveBeenCalledWith('second');
    api.pendingCount.calls.reset();
    permissions.set([]); TestBed.tick(); alert.refresh();
    expect(api.pendingCount).not.toHaveBeenCalled();
    expect(alert.count()).toBe(0);
  });

  it('relit le nombre chaque minute jusqu’à la destruction de l’application', () => {
    jasmine.clock().install();
    try {
      const { api } = create(['school']);
      api.pendingCount.calls.reset();
      jasmine.clock().tick(60_000);
      const calls = api.pendingCount.calls.count();
      expect(calls).toBe(document.hidden ? 0 : 1);
      TestBed.resetTestingModule();
      jasmine.clock().tick(180_000);
      expect(api.pendingCount.calls.count()).toBe(calls);
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
