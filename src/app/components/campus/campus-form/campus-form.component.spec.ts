import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import type { Campus } from '../../../models/campus/campus.model';
import { CampusService } from '../../../service/campus-service/campus.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { CampusFormComponent } from './campus-form.component';

const campus: Campus = { id: 'north', establishmentId: 'school', code: 'N', name: 'Nord', address: 'Rue 1', city: null, phone: null, enabled: true, createdAt: '', updatedAt: '' };

describe('CampusFormComponent', () => {
  const api = jasmine.createSpyObj('CampusService', ['create', 'update']);
  function create(value: Campus | null = null, permissions = ['can_campus_create', 'can_campus_update']) {
    api.create.calls.reset(); api.update.calls.reset();
    TestBed.configureTestingModule({ imports: [CampusFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions), { provide: CampusService, useValue: api }] });
    const fixture = TestBed.createComponent(CampusFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('campus', value);
    fixture.detectChanges();
    return fixture;
  }

  it('exige un code et un nom, puis crée une seule fois', () => {
    const component = create().componentInstance;
    component['save'](); expect(component['error']()).toContain('code et le nom'); expect(api.create).not.toHaveBeenCalled();
    api.create.and.returnValue(new Subject());
    Object.assign(component['value'], { code: ' nord ', name: ' Campus Nord ' });
    component['save'](); component['save']();
    expect(api.create).toHaveBeenCalledOnceWith('school', { code: 'NORD', name: 'Campus Nord', address: '', city: '', phone: '' });
  });

  it('préremplit la modification et permet d’effacer un champ facultatif', () => {
    const component = create(campus).componentInstance;
    const saved = jasmine.createSpy('saved'); component.saved.subscribe(saved);
    api.update.and.returnValue(of(campus));
    component['value'].address = ''; component['save']();
    expect(api.update).toHaveBeenCalledOnceWith('school', 'north', { code: 'N', name: 'Nord', address: '', city: '', phone: '' });
    expect(saved).toHaveBeenCalledOnceWith(campus);
  });

  it('explique un code déjà pris et garde la saisie', () => {
    const fixture = create(); const component = fixture.componentInstance;
    api.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    Object.assign(component['value'], { code: 'N', name: 'Nord' }); component['save'](); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('déjà utilisé, peut-être par un campus archivé');
    expect(component['value'].name).toBe('Nord');
  });

  it('n’envoie rien sans permission', () => {
    const component = create(null, []).componentInstance;
    Object.assign(component['value'], { code: 'N', name: 'Nord' }); component['save']();
    expect(api.create).not.toHaveBeenCalled();
  });
});
