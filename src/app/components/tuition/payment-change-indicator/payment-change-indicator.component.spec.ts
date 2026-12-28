import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PaymentChangeAlertService } from '../../../service/payment-change-alert-service/payment-change-alert.service';
import { PaymentChangeIndicatorComponent } from './payment-change-indicator.component';

describe('PaymentChangeIndicatorComponent', () => {
  const alerts = { school: signal<string | null>('school'), count: signal(3), refresh: jasmine.createSpy('refresh') };
  function create() {
    TestBed.configureTestingModule({ imports: [PaymentChangeIndicatorComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: PaymentChangeAlertService, useValue: alerts }] });
    const fixture = TestBed.createComponent(PaymentChangeIndicatorComponent);
    fixture.detectChanges();
    return { fixture, link: () => (fixture.nativeElement as HTMLElement).querySelector('a') };
  }
  beforeEach(() => { jasmine.clock().install(); alerts.school.set('school'); alerts.count.set(3); alerts.refresh.calls.reset(); });
  afterEach(() => jasmine.clock().uninstall());

  it('affiche le nombre à valider et ouvre les demandes de l’école', () => {
    const { fixture, link } = create();
    expect(link()?.getAttribute('href')).toBe('/establishments/school/payment-changes');
    expect(link()?.getAttribute('aria-label')).toBe('Demandes à valider : 3 en attente');
    expect(link()?.textContent).toContain('3');
    alerts.school.set(null); fixture.detectChanges();
    expect(link()).toBeNull();
  });

  it('relit le nombre chaque minute jusqu’à sa disparition', () => {
    const { fixture } = create();
    jasmine.clock().tick(60_000);
    const calls = alerts.refresh.calls.count();
    fixture.destroy();
    jasmine.clock().tick(180_000);
    expect(alerts.refresh.calls.count()).toBe(calls);
    expect(calls).toBe(document.hidden ? 0 : 1);
  });
});
