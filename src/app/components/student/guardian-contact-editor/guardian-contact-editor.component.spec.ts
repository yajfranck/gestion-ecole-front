import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GuardianContactEditorComponent } from './guardian-contact-editor.component';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
describe('GuardianContactEditorComponent',()=>{
  it('updates the student-specific contact and relationship without changing the email',async()=>{
    const guardian={id:'guardian',firstName:'Jean',lastName:'Test',email:'jean@example.org',phone:'111',relationship:'UNCLE' as const};
    const api=jasmine.createSpyObj<GuardianService>('GuardianService',['updateContact']);api.updateContact.and.returnValue(of({...guardian,phone:'222'}));
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:GuardianService,useValue:api}]});const fixture=TestBed.createComponent(GuardianContactEditorComponent);
    for(const [key,value] of Object.entries({establishmentId:'school',studentId:'student',guardian}))fixture.componentRef.setInput(key,value);fixture.detectChanges();await fixture.whenStable();
    const field=fixture.nativeElement.querySelector('input[name=phone]') as HTMLInputElement;field.value='222';field.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));fixture.detectChanges();
    expect(api.updateContact).toHaveBeenCalledWith('school','student','guardian',{phone:'222',postalAddress:null,relationship:'UNCLE'});
    expect(fixture.nativeElement.textContent).toContain('Coordonnées enregistrées');
  });
});
