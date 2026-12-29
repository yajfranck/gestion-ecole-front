import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { NotificationSettingsComponent } from './notification-settings.component';

describe('NotificationSettingsComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/notification-settings`;
  const settings = { smsAbsence: false, smsPaymentReminder: false, smsReportCard: false, monthlySmsLimit: 200, smsAvailable: false, smsUsedThisMonth: 3, smsFailedThisMonth: 1 };
  async function setup(editable: boolean) {
    TestBed.configureTestingModule({ imports: [NotificationSettingsComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.componentRef.setInput('establishmentId', 's'); fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(url).flush(settings);
    await fixture.whenStable();
    return { fixture, http, root: fixture.nativeElement as HTMLElement };
  }

  it('signale l’absence de service SMS et reste en lecture seule sans le droit', async () => {
    const { root } = await setup(false);
    expect(root.textContent).toContain('aucun SMS ne partira');
    expect(root.textContent).toContain('3 SMS utilisés sur 200, 1 non envoyés');
    expect(root.querySelector('fieldset')!.disabled).toBeTrue();
    expect(root.querySelector('button')).toBeNull();
  });

  it('enregistre seulement les réglages modifiables', async () => {
    const { http, root } = await setup(true);
    root.querySelector<HTMLInputElement>('input[name=smsAbsence]')!.click();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const save = http.expectOne(url);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ smsAbsence: true, smsPaymentReminder: false, smsReportCard: false, monthlySmsLimit: 200 });
    save.flush({ ...settings, smsAbsence: true });
    http.verify();
  });
});
