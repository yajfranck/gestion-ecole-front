import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AdmissionSettingsComponent } from './admission-settings.component';

describe('AdmissionSettingsComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['file', 'saveFile']);
  async function create(permissions = ['can_admission_settings_update']) {
    api.saveFile.calls.reset();
    api.file.and.returnValue(of({ open: false, instructions: null, documentTypes: [] }));
    api.saveFile.and.callFake((_: string, file: unknown) => of(file));
    TestBed.configureTestingModule({ imports: [AdmissionSettingsComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(AdmissionSettingsComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    await fixture.whenStable();
    return fixture;
  }

  it('refuse d’ouvrir les demandes sans pièce puis enregistre le dossier', async () => {
    const component = (await create()).componentInstance;
    component['open'] = true;
    component['save']();
    expect(component['error']()).toContain('au moins une pièce');
    component['add']();
    component['rows']()[0].label = ' Acte ';
    component['save']();
    expect(api.saveFile).toHaveBeenCalledOnceWith('school', { open: true, instructions: null, documentTypes: [{ id: null, label: 'Acte', instructions: null, required: true }] });
  });

  it('refuse deux pièces de même nom', async () => {
    const component = (await create()).componentInstance;
    component['add'](); component['add']();
    component['rows']()[0].label = 'Acte'; component['rows']()[1].label = 'acte';
    component['save']();
    expect(component['error']()).toContain('même nom');
  });

  it('est en lecture seule sans droit de modification', async () => {
    const root = (await create(['can_admission_read'])).nativeElement as HTMLElement;
    expect(root.querySelector('fieldset')?.disabled).toBeTrue();
    expect(root.querySelector('button[type="submit"]')).toBeNull();
  });
});
