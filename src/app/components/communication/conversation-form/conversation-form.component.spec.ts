import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { conversationFixture } from '../../../testing/communication-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { ConversationFormComponent } from './conversation-form.component';

describe('ConversationFormComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['create', 'recipients']);
  const guardian = { guardianId: 'g1', guardianName: 'Awa Exemple', studentId: 'ada', studentName: 'Ada Exemple' };
  const employee = { id: 'e1', name: 'Paul Exemple', position: 'Enseignant' };
  beforeEach(() => { jasmine.clock().install().mockDate(); });
  afterEach(() => jasmine.clock().uninstall());

  function create(permissions = ['can_conversation_create']) {
    api.create.calls.reset(); api.recipients.calls.reset();
    api.create.and.returnValue(of(conversationFixture()));
    api.recipients.and.returnValue(of({ employees: [employee], guardians: [guardian] }));
    TestBed.configureTestingModule({ imports: [ConversationFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions), { provide: ConversationService, useValue: api }] });
    const fixture = TestBed.createComponent(ConversationFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component['subject'] = 'Objet'; component['body'] = 'Texte';
    return { fixture, component };
  }

  it('recherche après une pause et à partir de deux caractères', () => {
    const { fixture, component } = create();
    component['onSearch']('a'); jasmine.clock().tick(300);
    expect(api.recipients).not.toHaveBeenCalled();
    component['onSearch']('ad'); component['onSearch']('ada'); jasmine.clock().tick(300);
    expect(api.recipients).toHaveBeenCalledOnceWith('school', 'ada');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Awa Exemple');
  });

  it('écrit au tuteur choisi à propos de l’enfant lié', () => {
    const { component } = create();
    component['save']();
    expect(component['error']()).toContain('Choisissez un destinataire');
    component['chooseGuardian'](guardian); component['save']();
    expect(api.create).toHaveBeenCalledOnceWith('school', { kind: 'SCHOOL_GUARDIAN', subject: 'Objet', body: 'Texte', studentId: 'ada', guardianId: 'g1', clientMessageId: jasmine.any(String) });
  });

  it('écrit à des collègues sans doublon ni donnée de tuteur', () => {
    const { component } = create();
    component['chooseGuardian'](guardian);
    component['selectKind']('INTERNAL');
    component['addEmployee'](employee); component['addEmployee'](employee); component['save']();
    expect(api.create).toHaveBeenCalledOnceWith('school', { kind: 'INTERNAL', subject: 'Objet', body: 'Texte', employeeIds: ['e1'], clientMessageId: jasmine.any(String) });
  });

  it('affiche le refus de lecture seule et garde la saisie', () => {
    const { component } = create();
    api.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'SUBSCRIPTION_READ_ONLY' } })));
    component['chooseGuardian'](guardian); component['save']();
    expect(component['error']()).toContain('en lecture seule');
    expect(component['body']).toBe('Texte');
  });

  it('n’envoie rien sans la permission', () => {
    const { component } = create([]);
    component['chooseGuardian'](guardian); component['save']();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('réutilise l’identifiant pour un renvoi identique seulement', () => {
    const { component } = create();
    api.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component['chooseGuardian'](guardian); component['save'](); component['save']();
    component['subject'] = 'Autre'; component['save']();
    const [first, retry, changed] = api.create.calls.allArgs().map((args: [string, { clientMessageId: string }]) => args[1].clientMessageId);
    expect(retry).toBe(first);
    expect(changed).not.toBe(first);
  });
});
