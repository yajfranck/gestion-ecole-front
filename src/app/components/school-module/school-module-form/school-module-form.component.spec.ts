import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SchoolModules } from '../../../models/school-module/school-module.model';
import { SchoolModuleService } from '../../../service/school-module-service/school-module.service';
import { schoolModulesFixture } from '../../../testing/school-module-fixture';
import { SchoolModuleFormComponent } from './school-module-form.component';

describe('SchoolModuleFormComponent', () => {
  const api = jasmine.createSpyObj('SchoolModuleService', ['update']);

  async function create(schools: SchoolModules[]) {
    api.update.calls.reset();
    api.update.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [SchoolModuleFormComponent], providers: [provideZonelessChangeDetection(), { provide: SchoolModuleService, useValue: api }] });
    const fixture = TestBed.createComponent(SchoolModuleFormComponent);
    fixture.componentRef.setInput('schools', schools);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, box: (code: string) => root.querySelector<HTMLInputElement>(`#module-${code}`)!, submit: () => root.querySelector<HTMLButtonElement>('button[type="submit"]')! };
  }

  it('n’envoie que les modules modifiés', async () => {
    const { fixture, box, submit } = await create([schoolModulesFixture('a', ['TIMETABLE'])]);
    expect(submit().disabled).toBeTrue();
    box('TUITION').click(); box('TIMETABLE').click(); box('ATTENDANCE').click(); box('ATTENDANCE').click();
    await fixture.whenStable();
    submit().click();
    expect(api.update).toHaveBeenCalledOnceWith({ establishmentIds: ['a'], enabledModules: ['TIMETABLE'], disabledModules: ['TUITION'] });
  });

  it('laisse inchangé un module réglé différemment selon les écoles', async () => {
    const { fixture, box, submit, root } = await create([schoolModulesFixture('a', ['TIMETABLE']), schoolModulesFixture('b')]);
    expect(box('TIMETABLE').indeterminate).toBeTrue();
    expect(root.textContent).toContain('Actif dans 1 école sur 2');
    box('TUITION').click();
    await fixture.whenStable();
    submit().click();
    expect(api.update).toHaveBeenCalledOnceWith({ establishmentIds: ['a', 'b'], enabledModules: [], disabledModules: ['TUITION'] });
  });

  it('signale un module absent de l’offre et affiche une erreur du serveur', async () => {
    const { fixture, root, box, submit } = await create([schoolModulesFixture('a', [], ['MULTI_CAMPUS'])]);
    expect(root.textContent).toContain('Non inclus dans l’offre active de l’école');
    api.update.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    box('TUITION').click(); await fixture.whenStable(); submit().click(); await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
    expect(submit().disabled).toBeFalse();
  });
});
