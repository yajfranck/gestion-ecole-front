import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { SchoolModuleService } from '../../../service/school-module-service/school-module.service';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { schoolModulesFixture } from '../../../testing/school-module-fixture';
import { SchoolModuleListComponent } from './school-module-list.component';

describe('SchoolModuleListComponent', () => {
  const api = jasmine.createSpyObj('SchoolModuleService', ['list', 'update']);
  const auth = jasmine.createSpyObj('AuthService', ['refreshSession']);

  async function create(platform = ['can_establishment_module_read', 'can_establishment_module_update']) {
    api.list.calls.reset(); auth.refreshSession.calls.reset();
    api.list.and.callFake((_: string, page: number) => of(pageOf([schoolModulesFixture(page ? 'c' : 'a', ['TUITION']), schoolModulesFixture(page ? 'd' : 'b')], page, page === 1)));
    auth.refreshSession.and.returnValue(of({}));
    TestBed.configureTestingModule({ imports: [SchoolModuleListComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], platform, true),
      { provide: SchoolModuleService, useValue: api }, { provide: AuthService, useValue: auth }] });
    const fixture = TestBed.createComponent(SchoolModuleListComponent);
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('liste les modules désactivés de chaque école', async () => {
    const { root } = await create();
    const rows = [...root.querySelectorAll('tbody tr')].map(row => row.textContent);
    expect(rows[0]).toContain('Finances');
    expect(rows[1]).toContain('Aucun');
  });

  it('garde la sélection d’une page à l’autre puis ouvre un réglage commun', async () => {
    const { fixture, component, root } = await create();
    root.querySelector<HTMLInputElement>('thead input')!.click();
    component['pages'].go(1);
    await fixture.whenStable();
    root.querySelector<HTMLInputElement>('tbody input')!.click();
    await fixture.whenStable();
    expect(root.textContent).toContain('3 écoles sélectionnées');
    component['editSelection']();
    expect(component['editing']()?.map(school => school.establishmentId)).toEqual(['a', 'b', 'c']);
  });

  it('règle les modules d’une école depuis le menu de sa ligne', async () => {
    const { component, root } = await create();
    expect(root.querySelectorAll('tbody td.cell-actions > button').length).toBe(0);
    root.querySelector<HTMLButtonElement>('tbody [role="menu"] button')!.click();
    expect(component['editing']()?.map(school => school.establishmentId)).toEqual(['a']);
  });

  it('relit la liste et les droits du compte après un enregistrement', async () => {
    const { fixture, component } = await create();
    component['editing'].set([schoolModulesFixture('a')]);
    component['onSaved']();
    await fixture.whenStable();
    expect(component['editing']()).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('n’offre aucune modification avec la seule lecture', async () => {
    const { root } = await create(['can_establishment_module_read']);
    expect(root.querySelector('input[type="checkbox"]')).toBeNull();
    expect(root.textContent).not.toContain('Gérer');
  });
});
