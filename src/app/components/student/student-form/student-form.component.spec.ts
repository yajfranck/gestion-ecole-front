import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { StudentFormComponent } from './student-form.component';
import { StudentService } from '../../../service/student-service/student.service';
import { Student } from '../../../models/student/student.model';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';

describe('StudentFormComponent', () => {
  const api = jasmine.createSpyObj('StudentService', ['createStudent', 'updateStudent', 'getStudent']);
  const student: Student = { id: 'student', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true };
  beforeEach(() => { api.createStudent.calls.reset(); api.updateStudent.calls.reset(); api.createStudent.and.returnValue(of({ id: 'student' })); TestBed.configureTestingModule({ imports: [StudentFormComponent], providers: [providePermissionFixture(['can_student_create', 'can_student_update']), provideZonelessChangeDetection(), { provide: StudentService, useValue: api }] }); });
  function create() { const fixture = TestBed.createComponent(StudentFormComponent); fixture.componentRef.setInput('establishmentId', 'school'); fixture.detectChanges(); return fixture.componentInstance; }
  it('valide les champs avant de créer un dossier sans numéro fourni par le client', () => {
    const component = create(); component['firstName'] = '   '; component['lastName'] = 'Nom'; component['save'](); expect(api.createStudent).not.toHaveBeenCalled();
    component['firstName'] = ' Ada '; component['lastName'] = ' Lovelace '; component['save'](); expect(api.createStudent).toHaveBeenCalledOnceWith('school', { firstName: 'Ada', lastName: 'Lovelace' });
  });
  it('conserve la saisie après une erreur et permet de refuser l’abandon', () => {
    api.createStudent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 }))); const component = create(); component['firstName'] = 'Ada'; component['lastName'] = 'Lovelace'; component['save']();
    expect(component['firstName']).toBe('Ada'); expect(component['error']()).toBeTruthy(); spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.stub(); expect(component.canClose()).toBeFalse();
  });
  it('bloque les doubles envois et la fermeture pendant l’enregistrement', () => {
    const response = new Subject<Student>(); api.createStudent.and.returnValue(response); const component = create(); component['firstName'] = 'Ada'; component['lastName'] = 'Lovelace'; component['save'](); component['save'](); expect(api.createStudent).toHaveBeenCalledTimes(1); expect(component.canClose()).toBeFalse();
  });

  it('valide et transmet la date de naissance facultative', () => {
    const component = create();
    component['firstName'] = 'Ada'; component['lastName'] = 'Exemple';
    component['dateOfBirth'] = '9999-12-31'; component['save']();
    expect(api.createStudent).not.toHaveBeenCalled();
    component['dateOfBirth'] = '2016-02-29'; component['save']();
    expect(api.createStudent).toHaveBeenCalledOnceWith('school', { firstName: 'Ada', lastName: 'Exemple', dateOfBirth: '2016-02-29' });
    expect(component['dateOfBirth']).toBe('');
  });

  function edit() {
    const fixture = TestBed.createComponent(StudentFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('student', student);
    fixture.detectChanges();
    return fixture;
  }

  it('préremplit le dossier et modifie uniquement le champ corrigé sans créer d’élève', () => {
    const fixture = edit(); const component = fixture.componentInstance;
    const updated = jasmine.createSpy('updated'); component.updated.subscribe(updated);
    expect(component.snapshot()).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(fixture.nativeElement.textContent).toContain('Modification du dossier STU-1');
    expect(fixture.nativeElement.querySelector('input[type="date"]')).toBeTruthy();
    api.updateStudent.and.returnValue(of({ ...student, firstName: 'Augusta' }));
    component['firstName'] = ' Augusta '; component['save']();
    expect(api.updateStudent).toHaveBeenCalledOnceWith('school', 'student', { firstName: 'Augusta' });
    expect(api.createStudent).not.toHaveBeenCalled();
    expect(updated).toHaveBeenCalledWith({ ...student, firstName: 'Augusta' });
  });

  it('corrige la date de naissance sans permettre de l’effacer', () => {
    const dated: Student = { ...student, dateOfBirth: '2015-03-01' };
    const fixture = TestBed.createComponent(StudentFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('student', dated);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component['dateOfBirth']).toBe('2015-03-01');

    component['dateOfBirth'] = '';
    component['save']();
    fixture.detectChanges();
    expect(api.updateStudent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('pas effacée');

    api.updateStudent.and.returnValue(of(dated));
    component['dateOfBirth'] = '2015-03-02';
    component['save']();
    expect(api.updateStudent).toHaveBeenCalledOnceWith('school', 'student', { dateOfBirth: '2015-03-02' });
  });

  it('transmet l’état civil normalisé et signale un matricule déjà utilisé', () => {
    const component = create();
    component['firstName'] = 'Awa'; component['lastName'] = 'Ngo'; component['gender'] = 'FEMALE';
    component['placeOfBirth'] = ' Douala '; component['nationalStudentNumber'] = 'a;b'; component['save']();
    expect(api.createStudent).not.toHaveBeenCalled();
    component['nationalStudentNumber'] = 'ce 24-1';
    api.createStudent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'NATIONAL_STUDENT_NUMBER_TAKEN' } })));
    component['save']();
    expect(api.createStudent).toHaveBeenCalledOnceWith('school', { firstName: 'Awa', lastName: 'Ngo', gender: 'FEMALE', placeOfBirth: 'Douala', nationalStudentNumber: 'CE24-1' });
    expect(component['error']()).toContain('matricule national est déjà porté');
  });

  it('propose la date de naissance et le sexe dans le parcours d’inscription, sans les autres champs d’état civil', () => {
    const fixture = TestBed.createComponent(StudentFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('initialIdentity', { firstName: 'Awa', lastName: 'Ngo', dateOfBirth: '2014-03-08', gender: 'FEMALE' });
    fixture.componentRef.setInput('showCivilDetails', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[name="studentGender"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[name="studentDateOfBirth"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[name="studentPlaceOfBirth"]')).toBeNull();
    expect(fixture.componentInstance.snapshot()).toEqual({ firstName: 'Awa', lastName: 'Ngo', dateOfBirth: '2014-03-08', gender: 'FEMALE' });
    api.createStudent.and.returnValue(of(student));
    fixture.componentInstance.submit();
    expect(api.createStudent).toHaveBeenCalledOnceWith('school', { firstName: 'Awa', lastName: 'Ngo', dateOfBirth: '2014-03-08', gender: 'FEMALE' });
  });

  it('efface le matricule enregistré et ne transmet que ce changement', () => {
    const fixture = TestBed.createComponent(StudentFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('student', { ...student, gender: 'FEMALE', nationalStudentNumber: 'CE24-1' });
    fixture.detectChanges();
    api.updateStudent.and.returnValue(of(student));
    fixture.componentInstance['nationalStudentNumber'] = ''; fixture.componentInstance['save']();
    expect(api.updateStudent).toHaveBeenCalledOnceWith('school', 'student', { nationalStudentNumber: '' });
  });

  it('continue sans écriture lorsque l’identité est inchangée', () => {
    const component = edit().componentInstance;
    const updated = jasmine.createSpy('updated'); component.updated.subscribe(updated);
    expect(component.canClose()).toBeTrue();
    component['save']();
    expect(updated).toHaveBeenCalledOnceWith(student);
    expect(api.updateStudent).not.toHaveBeenCalled(); expect(api.createStudent).not.toHaveBeenCalled();
  });

  it('conserve les corrections après un refus et interdit les mises à jour sans permission', () => {
    const fixture = edit(); const component = fixture.componentInstance;
    component['lastName'] = 'Byron';
    api.updateStudent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component['save']();
    expect(component.snapshot().lastName).toBe('Byron');
    expect(component['error']()).toBeTruthy(); expect(component.saving()).toBeFalse();
    spyOn(TestBed.inject(WorkspaceAccessService), 'hasPermission').and.returnValue(false);
    component['save']();
    expect(api.updateStudent).toHaveBeenCalledTimes(1); expect(api.createStudent).not.toHaveBeenCalled();
    expect(edit().nativeElement.querySelector('form')).toBeNull();
  });
  function withHealthAccess() {
    (TestBed.inject(WorkspaceAccessService).authorities as unknown as { set(value: string[]): void }).set(['can_student_update', 'can_student_health_read']);
  }
  it('masque la santé en modification sans le droit de la lire et ne la transmet jamais', () => {
    api.getStudent.calls.reset();
    const fixture = edit();
    expect(fixture.nativeElement.querySelector('textarea[name=studentHealthNotes]')).toBeNull();
    expect(api.getStudent).not.toHaveBeenCalled();
    fixture.componentInstance['healthNotes'] = 'Saisie impossible'; fixture.componentInstance['firstName'] = 'Augusta';
    api.updateStudent.and.returnValue(of(student));
    fixture.componentInstance['save']();
    expect(api.updateStudent).toHaveBeenCalledOnceWith('school', 'student', { firstName: 'Augusta' });
  });
  it('relit la fiche avant d’afficher la santé d’un élève venu d’une liste', () => {
    withHealthAccess();
    const detail = new Subject<Student>(); api.getStudent.and.returnValue(detail);
    const fixture = edit();
    expect(fixture.nativeElement.querySelector('textarea[name=studentHealthNotes]')).toBeNull();
    expect(fixture.componentInstance.snapshot()).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    detail.next({ ...student, healthNotes: 'Asthme' }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea[name=studentHealthNotes]')).not.toBeNull();
    expect(fixture.componentInstance['healthNotes']).toBe('Asthme');
    expect(fixture.componentInstance.canClose()).toBeTrue();
  });
  it('propose de réessayer lorsque la fiche détaillée est indisponible, sans effacer la santé', () => {
    withHealthAccess();
    api.getStudent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const fixture = edit();
    expect(fixture.nativeElement.textContent).toContain('Informations de santé indisponibles');
    api.updateStudent.and.returnValue(of(student));
    fixture.componentInstance['firstName'] = 'Augusta'; fixture.componentInstance['save']();
    expect(api.updateStudent).toHaveBeenCalledOnceWith('school', 'student', { firstName: 'Augusta' });
  });
  it('propose Santé en textarea et transmet les notes, puis leur effacement explicite', () => {
    withHealthAccess(); api.getStudent.and.returnValue(of(student));
    const fixture=edit();fixture.componentRef.setInput('detailed', true);fixture.detectChanges();expect(fixture.nativeElement.querySelector('textarea[name=studentHealthNotes]')).not.toBeNull();
    api.updateStudent.and.returnValue(of({...student,healthNotes:'Allergie'}));fixture.componentInstance['healthNotes']=' Allergie ';fixture.componentInstance['save']();
    expect(api.updateStudent).toHaveBeenCalledWith('school','student',{healthNotes:'Allergie'});
    fixture.componentRef.setInput('student',{...student,healthNotes:'Allergie'});fixture.detectChanges();fixture.componentInstance['healthNotes']='';
    fixture.componentInstance['save']();expect(api.updateStudent.calls.mostRecent().args[2]).toEqual({healthNotes:''});
  });

});
