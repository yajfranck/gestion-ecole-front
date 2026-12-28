import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { conversationFixture } from '../../../testing/communication-fixture';
import { GuardianConversationFormComponent } from './guardian-conversation-form.component';

describe('GuardianConversationFormComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['createAsGuardian']);
  const child = (id: string, establishmentId: string) => ({ id, establishmentId, studentNumber: id, firstName: id, lastName: 'Exemple' });
  async function create(children = [child('ada', 'school'), child('leo', 'other')]) {
    api.createAsGuardian.calls.reset();
    api.createAsGuardian.and.returnValue(of(conversationFixture()));
    TestBed.configureTestingModule({ imports: [GuardianConversationFormComponent], providers: [provideZonelessChangeDetection(), { provide: ConversationService, useValue: api }] });
    const fixture = TestBed.createComponent(GuardianConversationFormComponent);
    fixture.componentRef.setInput('children', children);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component['subject'] = 'Cantine'; component['body'] = 'Bonjour';
    return component;
  }

  it('écrit à l’école de l’enfant choisi', async () => {
    const component = await create();
    component['save']();
    expect(component['error']()).toContain('Choisissez l’enfant');
    component['childId'].set('leo'); component['save']();
    expect(api.createAsGuardian).toHaveBeenCalledOnceWith({ establishmentId: 'other', studentId: 'leo', subject: 'Cantine', body: 'Bonjour', clientMessageId: jasmine.any(String) });
  });

  it('retient l’enfant unique et exige un message', async () => {
    const component = await create([child('ada', 'school')]);
    expect(component['childId']()).toBe('ada');
    component['body'] = '  '; component['save']();
    expect(api.createAsGuardian).not.toHaveBeenCalled();
  });

  it('réutilise l’identifiant pour un renvoi identique seulement', async () => {
    const component = await create([child('ada', 'school')]);
    api.createAsGuardian.and.returnValue(throwError(() => new Error('réseau')));
    component['save'](); component['save']();
    component['body'] = 'Autre'; component['save']();
    const [first, retry, changed] = api.createAsGuardian.calls.allArgs().map((args: { clientMessageId: string }[]) => args[0].clientMessageId);
    expect(retry).toBe(first);
    expect(changed).not.toBe(first);
  });
});
