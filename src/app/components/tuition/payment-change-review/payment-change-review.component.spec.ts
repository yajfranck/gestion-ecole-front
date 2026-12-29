import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Employee } from '../../../models/employee/employee.model';
import type { PaymentChange } from '../../../models/payment-change/payment-change.model';
import { EmployeeService } from '../../../service/employee-service/employee.service';
import { PaymentChangeAlertService } from '../../../service/payment-change-alert-service/payment-change-alert.service';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { paymentChange } from '../../../testing/payment-change-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { PaymentChangeReviewComponent } from './payment-change-review.component';

const READER = ['can_payment_change_read'], REVIEWER = [...READER, 'can_payment_change_review'];
const ADMIN = [...REVIEWER, 'can_payment_change_settings_update', 'can_employee_read'];

describe('PaymentChangeReviewComponent', () => {
  function create(permissions: string[], content: PaymentChange[] = [paymentChange()], approvalRequired = true) {
    const api = jasmine.createSpyObj<PaymentChangeService>('PaymentChangeService', ['search', 'settings', 'approve', 'reject', 'saveSettings']);
    api.search.and.returnValue(of({ content, page: 0, first: true, last: true, totalElements: content.length, totalPages: 1 }));
    api.settings.and.returnValue(of({ approvalRequired, delegateEmployeeId: null, delegateName: null }));
    api.saveSettings.and.callFake((_, request) => of({ ...request, delegateName: request.delegateEmployeeId ? 'Ada Lovelace' : null }));
    api.approve.and.returnValue(of(paymentChange({ status: 'APPLIED' })));
    api.reject.and.returnValue(of(paymentChange({ status: 'REJECTED' })));
    const employees = jasmine.createSpyObj<EmployeeService>('EmployeeService', ['getEmployees']);
    const employee = { firstName: 'Ada', lastName: 'Lovelace', positionName: 'Directrice', enabled: true, loginEnabled: true };
    employees.getEmployees.and.returnValue(of([{ ...employee, id: 'ada' }, { ...employee, id: 'off', firstName: 'Sans', loginEnabled: false }] as unknown as Employee[]));
    const alerts = jasmine.createSpyObj<PaymentChangeAlertService>('PaymentChangeAlertService', ['refresh']);
    const confirm = jasmine.createSpy('confirm').and.callFake((_: string, accept: () => void) => accept());
    TestBed.configureTestingModule({ imports: [PaymentChangeReviewComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions),
      { provide: PaymentChangeService, useValue: api }, { provide: PaymentChangeAlertService, useValue: alerts }, { provide: EmployeeService, useValue: employees }, { provide: ConfirmationDialogService, useValue: { confirm } }] });
    const fixture = TestBed.createComponent(PaymentChangeReviewComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (text: string) => Array.from(root.querySelectorAll('button')).find(item => item.textContent?.trim() === text);
    return { fixture, component: fixture.componentInstance, root, api, employees, confirm, button, alerts };
  }

  it('montre à la caisse ses demandes, sans validation ni réglage', () => {
    const { root, button, employees } = create(READER, [paymentChange({ ownRequest: true })]);
    expect(root.textContent).toContain('Mes demandes');
    expect(root.textContent).toContain('Demande des parents');
    expect(root.textContent).toContain('accepté');
    expect(button('Valider')).toBeUndefined();
    expect(root.querySelector('input[name="approvalRequired"]')).toBeNull();
    expect(employees.getEmployees).not.toHaveBeenCalled();
  });

  it('valide la demande d’une autre personne et signale la modification', () => {
    const { component, button, api, alerts } = create(REVIEWER);
    let applied = 0; component.applied.subscribe(() => applied++);
    button('Valider')!.click();
    expect(api.approve).toHaveBeenCalledOnceWith('school', 'change');
    expect(applied).toBe(1);
    expect(alerts.refresh).toHaveBeenCalledTimes(1);
    expect(api.search).toHaveBeenCalledTimes(2);
  });

  it('interdit de valider sa propre demande', () => {
    const { component, root, button, api } = create(REVIEWER, [paymentChange({ ownRequest: true })]);
    expect(button('Valider')).toBeUndefined();
    expect(root.textContent).toContain('une autre personne doit la valider');
    component['approve'](paymentChange({ ownRequest: true }));
    expect(api.approve).not.toHaveBeenCalled();
  });

  it('exige un motif de refus et garde la saisie après une erreur', () => {
    const { component, api } = create(REVIEWER);
    component['openRejection'](paymentChange());
    component['reject']();
    expect(api.reject).not.toHaveBeenCalled();
    expect(component['rejectError']()).toContain('motif');
    component['comment'].set('Non prévu');
    api.reject.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['reject']();
    expect(component['rejected']()).not.toBeNull();
    api.reject.and.returnValue(of(paymentChange({ status: 'REJECTED' })));
    component['reject']();
    expect(api.reject).toHaveBeenCalledWith('school', 'change', 'Non prévu');
    expect(component['rejected']()).toBeNull();
  });

  it('confirme la désactivation et enregistre le délégué parmi les comptes actifs', () => {
    const { component, api, confirm } = create(ADMIN);
    expect(component['delegates']().map(option => option.id)).toEqual(['ada']);
    component['delegateId'].set('ada');
    component['saveSettings']();
    expect(confirm).not.toHaveBeenCalled();
    expect(api.saveSettings).toHaveBeenCalledWith('school', { approvalRequired: true, delegateEmployeeId: 'ada' });
    component['approvalRequired'].set(false);
    component['saveSettings']();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api.saveSettings).toHaveBeenCalledWith('school', { approvalRequired: false, delegateEmployeeId: 'ada' });
  });

  it('annonce que les demandes s’appliquent aussitôt sans double validation', () => {
    const { root } = create(READER, [], false);
    expect(root.textContent).toContain('s’appliquent aussitôt');
    expect(root.textContent).toContain('Aucune demande.');
  });

  it('filtre les demandes par état', () => {
    const { fixture, api, button } = create(REVIEWER);
    button('Refusées')!.click();
    fixture.detectChanges();
    expect(button('Refusées')!.getAttribute('aria-pressed')).toBe('true');
    expect(api.search.calls.mostRecent().args[1]).toBe('REJECTED');
  });

  it('résume une demande traitée et replie son détail', () => {
    const { root, button } = create(REVIEWER, [paymentChange({ status: 'REJECTED', reviewedBy: 'Paul Chef', reviewedAt: '2026-12-29T10:00:00Z', reviewComment: 'Non prévu' })]);
    expect(root.textContent).toContain('Paul Chef');
    expect(root.textContent).toContain('Non prévu');
    expect(root.querySelector('li details')!.hasAttribute('open')).toBeFalse();
    expect(button('Valider')).toBeUndefined();
  });

  it('ouvre le réglage si son chargement échoue', () => {
    const { fixture, component, root, api } = create(ADMIN);
    const panel = root.querySelector<HTMLDetailsElement>('details.form-panel')!;
    expect(panel.open).toBeFalse();
    api.settings.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    component['loadSettings']();
    fixture.detectChanges();
    expect(panel.open).toBeTrue();
  });
});
