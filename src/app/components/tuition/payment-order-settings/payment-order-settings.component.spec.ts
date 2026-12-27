import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PaymentOrderSettingsComponent } from './payment-order-settings.component';
import { PaymentOrderService } from '../../../service/payment-order-service/payment-order.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import type { PaymentOrderConfiguration } from '../../../models/tuition/payment-order.model';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('PaymentOrderSettingsComponent', () => {
  const configuration: PaymentOrderConfiguration = {enabled: false, mode: 'FULL_PAYMENT', version: 0, feeTypes: [
    {feeTypeId: 'first', name: 'Inscription', priority: 1, blocking: true},
    {feeTypeId: 'second', name: 'Scolarité', priority: 2, blocking: true}]};
  async function setup(canEdit = true) {
    const api = jasmine.createSpyObj<PaymentOrderService>('PaymentOrderService', ['get', 'save']);
    api.get.and.returnValue(of(configuration)); api.save.and.callFake((_school, config) => of({...config, version: 1}));
    let confirm: (() => void) | undefined;
    TestBed.configureTestingModule({imports: [PaymentOrderSettingsComponent], providers: [provideZonelessChangeDetection(),
      {provide: PaymentOrderService, useValue: api},
      {provide: WorkspaceAccessService, useValue: {hasPermission: () => canEdit}},
      {provide: ConfirmationDialogService, useValue: {confirm: (_message: string, callback: () => void) => { confirm = callback; }}}
    ]});
    const fixture = TestBed.createComponent(PaymentOrderSettingsComponent); fixture.componentRef.setInput('establishmentId', 'school'); fixture.detectChanges(); await fixture.whenStable();
    return {fixture, api, confirm: () => confirm?.()};
  }
  it('reorders with accessible arrows and requires confirmation before saving', async () => {
    const {fixture, api, confirm} = await setup(); const element: HTMLElement = fixture.nativeElement;
    (element.querySelector('[aria-label="Descendre Inscription"]') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(element.querySelector('li')?.textContent).toContain('Scolarité');
    (element.querySelector('button.btn-primary') as HTMLButtonElement).click();
    expect(api.save).not.toHaveBeenCalled(); confirm(); fixture.detectChanges();
    const saved = api.save.calls.mostRecent().args[1];
    expect(saved.feeTypes.map(type => type.feeTypeId)).toEqual(['second', 'first']);
    expect(saved.feeTypes.map(type => type.priority)).toEqual([1, 2]);
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('ordre de paiement a été enregistré');
  });
  it('keeps blocking distinct from activation and enrollment requirements', async () => {
    const {fixture, api, confirm} = await setup(); const element: HTMLElement = fixture.nativeElement;
    (element.querySelector('[aria-label="Inscription bloquant"]') as HTMLInputElement).click(); fixture.detectChanges();
    (element.querySelector('button.btn-primary') as HTMLButtonElement).click(); confirm();
    const saved = api.save.calls.mostRecent().args[1]; expect(saved.enabled).toBeFalse(); expect(saved.feeTypes[0].blocking).toBeFalse();
  });
  it('renders the configuration read-only without update permission', async () => {
    const {fixture, api} = await setup(false); const element: HTMLElement = fixture.nativeElement;
    expect((element.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBeTrue();
    expect(element.querySelector('button.btn-primary')).toBeNull(); expect(api.save).not.toHaveBeenCalled();
  });
  it('signals ordered types without a fee, or limited to some classes, once the fees are known', async () => {
    const {fixture} = await setup(); const items = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li'), item => item.textContent ?? '');
    expect(items().join()).not.toContain('Aucun frais défini');
    const fee = (scope: string) => [{feeTypeId: 'second', scope}];
    fixture.componentRef.setInput('fees', fee('SCHOOL_CLASS')); fixture.detectChanges();
    expect(items()[0]).toContain('Aucun frais défini cette année'); expect(items()[1]).toContain('Demandé seulement aux classes');
    fixture.componentRef.setInput('fees', fee('ACADEMIC_YEAR')); fixture.detectChanges();
    expect(items()[1]).not.toContain('Demandé seulement');
  });
});
