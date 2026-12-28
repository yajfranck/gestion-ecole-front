import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture, admissionFixture } from '../../../testing/admission-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AdmissionListComponent } from './admission-list.component';

describe('AdmissionListComponent', () => {
  it('filtre côté serveur et ouvre un dossier', async () => {
    const api = jasmine.createSpyObj('AdmissionService', ['list', 'find', 'file']);
    api.list.and.returnValue(of(pageOf([admissionFixture({ status: 'SUBMITTED' })])));
    api.find.and.returnValue(of(admissionDetailFixture({ status: 'SUBMITTED' }, true)));
    api.file.and.returnValue(of(admissionDetailFixture().file));
    TestBed.configureTestingModule({ imports: [AdmissionListComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), providePermissionFixture(['can_admission_read']), { provide: AdmissionService, useValue: api },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ establishmentId: 'school' })) } }] });
    const fixture = TestBed.createComponent(AdmissionListComponent);
    await fixture.whenStable();
    fixture.componentInstance['status'].set('SUBMITTED');
    await fixture.whenStable();
    expect(api.list).toHaveBeenCalledWith('school', 'SUBMITTED', '', 0);
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('tbody [role="menu"] button')!.click();
    await fixture.whenStable();
    expect(root.querySelector('dialog')?.textContent).toContain('acte.pdf');
    fixture.componentInstance['opened'].set(null);
    fixture.componentInstance['view'].set('file');
    await fixture.whenStable();
    expect(api.file).toHaveBeenCalledOnceWith('school');
  });
});
