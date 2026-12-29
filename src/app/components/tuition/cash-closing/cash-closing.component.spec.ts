import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { CashClosing, OpenCashDesk } from '../../../models/cash-closing/cash-closing.model';
import { CashClosingService } from '../../../service/cash-closing-service/cash-closing.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { pageOf } from '../../../testing/page-fixture';
import { CashClosingComponent } from './cash-closing.component';

describe('CashClosingComponent', () => {
  const cash = { paymentMethodCode: 'CASH', paymentMethodName: 'Espèces', currency: 'XAF', received: 500, returned: 200, expected: 300 };
  const desk: OpenCashDesk = { cashier: 'caisse@example.org', since: '2026-09-07T07:00:00Z', operations: 2, lines: [cash] };
  const closing: CashClosing = { id: 'c1', own: false, cashier: 'caisse@example.org', periodStart: '2026-09-07T07:00:00Z', closedAt: '2026-09-07T17:00:00Z', comment: null, verifiedBy: null, verifiedAt: null, verificationComment: null, lines: [{ ...cash, openingFloat: 0, counted: 250, difference: -50 }] };
  let api: jasmine.SpyObj<CashClosingService>;
  let permissions: string[];
  beforeEach(() => {
    permissions = ['can_payment_closing_create', 'can_payment_closing_read', 'can_payment_closing_verify'];
    api = jasmine.createSpyObj('CashClosingService', ['current', 'close', 'search', 'verify']);
    api.current.and.returnValue(of(desk)); api.close.and.returnValue(of(closing)); api.verify.and.returnValue(of(closing));
    api.search.and.returnValue(of(pageOf([closing, { ...closing, id: 'c2', own: true }])));
    TestBed.configureTestingModule({ imports: [CashClosingComponent], providers: [provideZonelessChangeDetection(), { provide: CashClosingService, useValue: api },
      { provide: WorkspaceAccessService, useValue: { hasPermission: (code: string) => permissions.includes(code) } },
      { provide: ConfirmationDialogService, useValue: { confirm: (_: string, action: () => void) => action() } }] });
  });
  async function create() {
    const fixture = TestBed.createComponent(CashClosingComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    await fixture.whenStable();
    return fixture;
  }

  it('calcule l’écart avec le fonds de caisse et exige une explication', async () => {
    const component = (await create()).componentInstance;
    component['setFloat'](cash, 100); component['setCounted'](cash, 350);
    expect(component['difference'](cash)).toBe(-50);
    component['close']();
    expect(api.close).not.toHaveBeenCalled(); expect(component['formError']()).toContain('écart');
    component['comment'].set('Pièce manquante'); component['close']();
    expect(api.close).toHaveBeenCalledOnceWith('school', { lines: [{ paymentMethodCode: 'CASH', currency: 'XAF', expected: 300, openingFloat: 100, counted: 350 }], comment: 'Pièce manquante' });
  });

  it('recharge la caisse si elle a bougé, en gardant le comptage', async () => {
    api.close.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'CASH_MOVED' } })));
    const fixture = await create(); const component = fixture.componentInstance;
    component['setCounted'](cash, 300); component['close'](); await fixture.whenStable();
    expect(component['formError']()).toContain('a bougé'); expect(api.current).toHaveBeenCalledTimes(2);
    expect(component['counted']()['CASH:XAF']).toBe(300);
  });

  it('propose la seconde signature sauf sur sa propre clôture', async () => {
    const fixture = await create();
    const buttons = [...fixture.nativeElement.querySelectorAll('button')].filter((button: HTMLButtonElement) => button.textContent?.trim() === 'Contresigner');
    expect(buttons.length).toBe(1);
    (buttons[0] as HTMLButtonElement).click();
    expect(api.verify).toHaveBeenCalledOnceWith('school', 'c1', null);
    permissions = ['can_payment_closing_read'];
    const reader = await create();
    expect(reader.nativeElement.textContent).not.toContain('Ma caisse'); expect(reader.nativeElement.textContent).not.toContain('Contresigner');
  });
});
