import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { LicenseService } from '../../../service/license-service/license.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { LicenseOfferFormComponent } from './license-offer-form.component';

describe('LicenseOfferFormComponent', () => {
  const api = jasmine.createSpyObj('LicenseService', ['createOffer']);
  function create(platform = ['can_license_offer_create']) {
    api.createOffer.calls.reset();
    TestBed.configureTestingModule({ imports: [LicenseOfferFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(['can_license_offer_create'], [], platform, platform.length > 0), { provide: LicenseService, useValue: api }] });
    const fixture = TestBed.createComponent(LicenseOfferFormComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component['name'] = ' Offre complète '; component['code'] = ' FULL ';
    return { fixture, component };
  }

  it('exige au moins une fonctionnalité puis transmet l’offre', () => {
    const { component } = create();
    const created = jasmine.createSpy('created'); component.created.subscribe(created);
    component['save'](); expect(api.createOffer).not.toHaveBeenCalled();
    api.createOffer.and.returnValue(of({ id: 'offer' }));
    component['toggle']('TUITION', true); component['save']();
    expect(api.createOffer).toHaveBeenCalledOnceWith({ code: 'FULL', name: 'Offre complète', features: ['TUITION'] });
    expect(created).toHaveBeenCalled();
  });

  it('propose l’option « Plusieurs campus », décochée au départ, et transmet MULTI_CAMPUS', () => {
    const { fixture, component } = create();
    api.createOffer.and.returnValue(of({ id: 'offer' }));
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[name="MULTI_CAMPUS"]')!;
    expect(box.closest('label')!.textContent).toContain('Plusieurs campus');
    expect(box.checked).toBeFalse();
    box.checked = true; box.dispatchEvent(new Event('change'));
    component['save']();
    expect(api.createOffer.calls.mostRecent().args[0].features).toEqual(['MULTI_CAMPUS']);
  });

  it('conserve la saisie lorsque le code existe déjà', () => {
    const { fixture, component } = create();
    api.createOffer.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['toggle']('TUITION', true); component['save'](); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('utilise déjà ce code');
    expect(component['code']).toBe(' FULL ');
  });

  it('refuse la création hors du périmètre plateforme', () => {
    const { component } = create([]);
    component['toggle']('TUITION', true); component['save']();
    expect(api.createOffer).not.toHaveBeenCalled();
  });
});
