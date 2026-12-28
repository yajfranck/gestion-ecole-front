import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { PaymentChangePageComponent } from './payment-change-page.component';

describe('PaymentChangePageComponent', () => {
  it('affiche les demandes de l’école ouverte', () => {
    TestBed.configureTestingModule({ imports: [PaymentChangePageComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), providePermissionFixture(['can_payment_change_read'])] });
    const fixture = TestBed.createComponent(PaymentChangePageComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-payment-change-review')).toBeNull();
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school', establishmentName: 'École', academicYearId: null, academicYearName: null });
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(request => request.url.endsWith('/establishments/school/payment-changes'));
    expect(fixture.nativeElement.textContent).toContain('Demandes de la caisse');
  });
});
