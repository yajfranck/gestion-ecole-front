import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClassroomManagerComponent } from './classroom-manager.component';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { environment } from '../../../../environments/environment';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';

const room = { id: 'room', establishmentId: 'school', academicYearId: 'year', schoolClassId: 'class', code: 'A', name: 'Sixième A', maxStudents: 40, enabled: true };
const roomB = { ...room, id: 'room-b', code: 'B', name: 'Sixième B', maxStudents: 32 };

describe('ClassroomManagerComponent', () => {
  const url = `${environment.apiUrl}/establishments/school/school-years/year/classes/class/classrooms`;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ClassroomManagerComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), providePermissionFixture(['can_school_class_read', 'can_school_class_create', 'can_school_class_update', 'can_school_class_delete'])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function create(rooms: unknown[] = [room, { ...room, id: 'foreign', schoolClassId: 'other' }], schoolClass: { code: string; name: string } | null = null) {
    const fixture = TestBed.createComponent(ClassroomManagerComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('academicYearId', 'year'); fixture.componentRef.setInput('schoolClassId', 'class'); fixture.componentRef.setInput('schoolClass', schoolClass); fixture.detectChanges();
    http.expectOne(url).flush(rooms); fixture.detectChanges(); return fixture;
  }

  it('préremplit les salles dans une grille commune et exclut les autres classes', async () => {
    const fixture = create(); await fixture.whenStable();
    expect(fixture.componentInstance['rows'].map(row => row.saved)).toEqual([room]);
    expect([...fixture.nativeElement.querySelectorAll('input')].map((input: HTMLInputElement) => input.value)).toEqual(['A', 'Sixième A', '40']);
    expect(fixture.nativeElement.querySelectorAll('app-form-rows').length).toBe(1);
    expect(fixture.nativeElement.querySelector('button[aria-label="Archiver la salle Sixième A"] svg')).not.toBeNull();
  });

  it('modifie une salle sur sa ligne et ne renvoie pas les lignes inchangées', () => {
    const fixture = create([room, roomB]); const component = fixture.componentInstance;
    component['rows'][0].code = ' a '; component['rows'][0].name = ' Salle A '; component['rows'][0].maxStudents = 38;
    component['save'](); const request = http.expectOne(`${url}/room`);
    expect(request.request.method).toBe('PATCH'); expect(request.request.body).toEqual({ code: 'A', name: 'Salle A', maxStudents: 38 });
    request.flush({ ...room, name: 'Salle A', maxStudents: 38 });
    expect(component['rows'][0].saved?.name).toBe('Salle A'); expect(component.saving()).toBeFalse();
    component['save'](); http.expectNone(() => true);
  });

  it('ajoute et retire une ligne sans appel API avant enregistrement', () => {
    const fixture = create(); const component = fixture.componentInstance;
    component['add'](); component['add'](); expect(component['rows'].length).toBe(3);
    component['remove'](component['rows'][1]); expect(component['rows'].length).toBe(2);
    http.expectNone(() => true);
    component['remove'](component['rows'][1]); expect(component['rows'].length).toBe(1);
  });

  it('propose la salle suivante avec la même capacité, puis l’enregistre', () => {
    const component = create([room, roomB]).componentInstance;
    component['add']();
    expect(component['rows'][2]).toEqual(jasmine.objectContaining({ saved: null, code: 'C', name: 'Sixième C', maxStudents: 32, campusId: '' }));
    component['save']();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ code: 'C', name: 'Sixième C', maxStudents: 32 });
    request.flush({ ...room, id: 'room-c', code: 'C', name: 'Sixième C', maxStudents: 32 });
  });

  it('recopie la ligne précédente quand la salle porte le nom de sa classe', () => {
    const component = create([{ ...room, code: 'TD', name: 'Terminale D' }], { code: 'TD', name: 'Terminale D' }).componentInstance;
    component['add']();
    expect(component['rows'][1]).toEqual(jasmine.objectContaining({ code: 'TD', name: 'Terminale D', maxStudents: 40 }));
    component['save'](); expect(component['error']()).toContain('code différent'); http.expectNone(() => true);
  });

  it('amorce la première salle avec le nom de la classe, puis enchaîne', async () => {
    const fixture = create([], { code: '6', name: 'Sixième' }); await fixture.whenStable();
    const component = fixture.componentInstance;
    expect([...fixture.nativeElement.querySelectorAll('input')].map((input: HTMLInputElement) => input.value)).toEqual(['', 'Sixième ', '']);
    Object.assign(component['rows'][0], { code: '1', name: 'Sixième 1', maxStudents: 40 });
    component['add']();
    expect(component['rows'][1]).toEqual(jasmine.objectContaining({ code: '2', name: 'Sixième 2', maxStudents: 40 }));
  });

  it('refuse un nom déjà pris, sans bloquer sur d’anciens doublons', () => {
    const component = create([room, { ...roomB, name: 'Sixième A' }]).componentInstance;
    component['rows'][0].maxStudents = 41; component['save']();
    http.expectOne(`${url}/room`).flush({ ...room, maxStudents: 41 });
    component['add'](); Object.assign(component['rows'][2], { code: 'C', name: ' sixième a ', maxStudents: 30 });
    component['save'](); expect(component['error']()).toContain('nom différent'); http.expectNone(() => true);
  });

  it('valide toutes les lignes et les doublons avant tout envoi', () => {
    const component = create().componentInstance;
    component['add'](); Object.assign(component['rows'][1], { code: 'A', name: 'Salle B', maxStudents: 32 });
    component['save'](); expect(component['error']()).toContain('code différent'); http.expectNone(() => true);
    component['rows'][1].code = 'B'; component['rows'][1].maxStudents = 1.5;
    component['save'](); expect(component['error']()).toContain('capacité entière'); http.expectNone(() => true);
  });

  it('conserve les succès partiels et reprend seulement la salle en échec', () => {
    const fixture = create([]); const component = fixture.componentInstance;
    Object.assign(component['rows'][0], { code: 'B', name: 'Sixième B', maxStudents: 32 }); component['add']();
    Object.assign(component['rows'][1], { code: 'C', name: 'Sixième C', maxStudents: 30 }); component['save']();
    const first = http.expectOne(url); expect(first.request.method).toBe('POST'); first.flush(roomB);
    const second = http.expectOne(url); expect(second.request.body.code).toBe('C'); second.flush({}, { status: 409, statusText: 'Conflict' });
    expect(component.saving()).toBeFalse(); expect(component['rows'][0].saved?.id).toBe('room-b'); expect(component['rows'][1].code).toBe('C');
    component['save'](); const retry = http.expectOne(url); expect(retry.request.body.code).toBe('C'); retry.flush({ ...roomB, id: 'room-c', code: 'C', name: 'Sixième C', maxStudents: 30 });
    expect(component['rows'].every(row => !!row.saved)).toBeTrue(); http.expectNone(() => true);
  });

  it('confirme l’archivage et conserve la salle et les saisies après un refus', () => {
    const component = create().componentInstance; component['add'](); component['rows'][1].name = 'En préparation';
    const confirmation = spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.stub();
    component['remove'](component['rows'][0]); expect(confirmation).toHaveBeenCalled(); http.expectNone(() => true);
    confirmation.calls.mostRecent().args[1](); http.expectOne(`${url}/room`).flush(null, { status: 409, statusText: 'Conflict' });
    expect(component['error']()).toContain('Déplacez les élèves'); expect(component['rows'].length).toBe(2); expect(component['rows'][1].name).toBe('En préparation');
    component['remove'](component['rows'][0]); confirmation.calls.mostRecent().args[1](); http.expectOne(`${url}/room`).flush(null);
    expect(component['rows'].length).toBe(1); expect(component['rows'][0].name).toBe('En préparation');
  });

  it('respecte les permissions de consultation seule', async () => {
    spyOn(TestBed.inject(WorkspaceAccessService), 'hasPermission').and.callFake(permission => permission === 'can_school_class_read');
    const fixture = create(); await fixture.whenStable(); const component = fixture.componentInstance;
    component['add'](); component['rows'][0].name = 'Non autorisé'; component['save'](); component['remove'](component['rows'][0]);
    expect(component['rows'].length).toBe(1); http.expectNone(() => true);
    expect(fixture.nativeElement.querySelector('input').readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).not.toContain('Ajouter une salle');
    expect(fixture.nativeElement.querySelector('button[title="Archiver la salle"]')).toBeNull();
  });

  describe('campus', () => {
    const north = { id: 'north', establishmentId: 'school', code: 'N', name: 'Campus Nord', address: null, city: null, phone: null, enabled: true, createdAt: '', updatedAt: '' };
    function withCampuses() {
      spyOn(TestBed.inject(CampusAccessService), 'available').and.returnValue(true);
      spyOn(TestBed.inject(CampusAccessService), 'campuses').and.returnValue([north]);
    }

    it('reste invisible et n’envoie rien sans l’option', async () => {
      const fixture = create([{ ...room, campusId: 'north', campusName: 'Campus Nord' }]); await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('select')).toBeNull();
      fixture.componentInstance['rows'][0].name = 'Salle A'; fixture.componentInstance['save']();
      expect(http.expectOne(`${url}/room`).request.body).toEqual({ code: 'A', name: 'Salle A', maxStudents: 40 });
    });

    it('rattache, retire et ne renvoie pas un campus inchangé', () => {
      withCampuses();
      const component = create([room, { ...roomB, campusId: 'north', campusName: 'Campus Nord' }]).componentInstance;
      component['rows'][0].campusId = 'north'; component['rows'][1].campusId = ''; component['save']();
      const attach = http.expectOne(`${url}/room`);
      expect(attach.request.body.campusId).toBe('north');
      attach.flush({ ...room, campusId: 'north', campusName: 'Campus Nord' });
      const detach = http.expectOne(`${url}/room-b`);
      expect(detach.request.body.clearCampus).toBeTrue();
      expect('campusId' in detach.request.body).toBeFalse();
      detach.flush(roomB);
      component['save'](); http.expectNone(() => true);
    });

    it('reprend le campus précédent, sauf s’il est archivé', () => {
      withCampuses();
      const component = create([{ ...room, campusId: 'north', campusName: 'Campus Nord' }]).componentInstance;
      component['add'](); expect(component['rows'][1].campusId).toBe('north');
      component['rows'][1].campusId = 'old'; component['add'](); expect(component['rows'][2].campusId).toBe('');
    });

    it('garde visible le campus archivé d’une salle', () => {
      withCampuses();
      const fixture = create([{ ...room, campusId: 'old', campusName: 'Ancien site' }]);
      const options = [...fixture.nativeElement.querySelectorAll('option')].map((option: HTMLOptionElement) => option.textContent?.trim());
      expect(options).toEqual(['Aucun campus', 'Ancien site (archivé)', 'Campus Nord']);
    });
  });
});
