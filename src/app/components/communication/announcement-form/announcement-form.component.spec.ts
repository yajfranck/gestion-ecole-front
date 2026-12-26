import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Announcement } from '../../../models/communication/announcement.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { announcementFixture } from '../../../testing/communication-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AnnouncementFormComponent } from './announcement-form.component';

describe('AnnouncementFormComponent', () => {
  const api = jasmine.createSpyObj('AnnouncementService', ['save']);
  const years = jasmine.createSpyObj('AcademicYearService', ['getClasses']);

  async function create(item: Announcement | null = null, permissions = ['can_announcement_create', 'can_announcement_update', 'can_school_class_read']) {
    api.save.calls.reset();
    api.save.and.returnValue(of(announcementFixture()));
    years.getClasses.calls.reset();
    years.getClasses.and.returnValue(of([{ id: 'c6', name: '6e', enabled: true }, { id: 'old', name: 'Ancienne', enabled: false }]));
    TestBed.configureTestingModule({ imports: [AnnouncementFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions),
      { provide: AnnouncementService, useValue: api }, { provide: AcademicYearService, useValue: years }] });
    TestBed.inject(WorkspaceContextService).academicYears.set([{ id: 'year', establishmentId: 'school', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true }]);
    const fixture = TestBed.createComponent(AnnouncementFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('announcement', item);
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance };
  }

  it('cible les tuteurs des classes choisies avec leur année', async () => {
    const { component } = await create();
    component['title'] = ' Sortie '; component['body'] = 'Vendredi';
    component['selectTarget']('CLASSES');
    expect(years.getClasses).toHaveBeenCalledOnceWith('school', 'year');
    expect(component['classes']().map(item => item.id)).toEqual(['c6']);
    component['save']();
    expect(component['error']()).toContain('au moins une classe');
    component['toggleClass']('c6', true); component['save']();
    expect(api.save).toHaveBeenCalledOnceWith('school', { title: 'Sortie', body: 'Vendredi', audience: 'GUARDIANS', academicYearId: 'year', schoolClassIds: ['c6'], expiresAt: null }, undefined);
  });

  it('retire l’année et les classes pour une audience générale', async () => {
    const { component } = await create(announcementFixture({ audience: 'GUARDIANS', academicYearId: 'year', schoolClassIds: ['c6'] }));
    expect(component['target']()).toBe('CLASSES');
    component['selectTarget']('STAFF'); component['save']();
    expect(api.save).toHaveBeenCalledOnceWith('school', jasmine.objectContaining({ audience: 'STAFF', academicYearId: null, schoolClassIds: [] }), 'a1');
  });

  it('demande explicitement d’effacer une fin d’affichage existante', async () => {
    const { component } = await create(announcementFixture({ expiresAt: '2030-01-01T08:00:00Z' }));
    component['expiresAt'] = ''; component['save']();
    expect(api.save.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ expiresAt: null, clearExpiresAt: true }));
  });

  it('refuse une fin d’affichage passée', async () => {
    const { component } = await create();
    component['title'] = 'Titre'; component['body'] = 'Texte'; component['expiresAt'] = '2020-01-01T08:00';
    component['save']();
    expect(component['error']()).toContain('dans le futur');
    expect(api.save).not.toHaveBeenCalled();
  });

  it('conserve la saisie et explique un brouillon déjà publié', async () => {
    const { component } = await create(announcementFixture());
    api.save.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['save']();
    expect(component['error']()).toContain('plus un brouillon');
    expect(component['title']).toBe('Réunion');
    expect(component['saving']()).toBeFalse();
  });

  it('ne propose pas les classes sans droit de les lire', async () => {
    const { fixture } = await create(null, ['can_announcement_create']);
    expect(fixture.nativeElement.querySelector('option[value="CLASSES"]')).toBeNull();
  });
});
