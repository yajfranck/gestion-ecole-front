import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Conversation } from '../../../models/communication/conversation.model';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { conversationFixture, messageFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { ConversationThreadComponent } from './conversation-thread.component';

describe('ConversationThreadComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['messages', 'reply', 'markRead', 'close']);
  const summary = { refresh: jasmine.createSpy('refresh') };
  const scope = { establishmentId: 'school' };
  async function create(conversation: Conversation = conversationFixture(), last = true) {
    for (const spy of [api.messages, api.reply, api.markRead, api.close, summary.refresh]) spy.calls.reset();
    api.messages.and.returnValue(of(pageOf([messageFixture('m2'), messageFixture('m1', { mine: true })], 0, last)));
    api.markRead.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [ConversationThreadComponent], providers: [provideZonelessChangeDetection(), { provide: ConversationService, useValue: api }, { provide: CommunicationSummaryService, useValue: summary },
      { provide: ConfirmationDialogService, useValue: { confirm: (_message: string, accept: () => void) => accept() } }] });
    const fixture = TestBed.createComponent(ConversationThreadComponent);
    fixture.componentRef.setInput('scope', scope);
    fixture.componentRef.setInput('conversation', conversation);
    fixture.componentRef.setInput('canReply', true);
    fixture.componentRef.setInput('canClose', true);
    const changed: Conversation[] = [];
    fixture.componentInstance.changed.subscribe(item => { changed.push(item); if (item.id === fixture.componentInstance.conversation().id) fixture.componentRef.setInput('conversation', item); });
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement, changed };
  }

  it('affiche les messages du plus ancien au plus récent et ajoute les précédents', async () => {
    const { fixture, component, root } = await create(conversationFixture(), false);
    api.messages.and.returnValue(of(pageOf([messageFixture('m1'), messageFixture('m0')], 1, true)));
    component['loadOlder'](); await fixture.whenStable();
    expect(api.messages).toHaveBeenCalledWith(scope, 'c1', 1);
    expect([...root.querySelectorAll('ol li p:last-child')].map(item => item.textContent)).toEqual(['Message m0', 'Message m1', 'Message m2']);
    expect(root.textContent).not.toContain('messages plus anciens');
  });

  it('marque comme lu un message arrivé après le chargement de la liste', async () => {
    await create(conversationFixture({ unreadCount: 0 }));
    expect(api.markRead).toHaveBeenCalledOnceWith(scope, 'c1');
    expect(summary.refresh).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();
    const { changed } = await create(conversationFixture({ unreadCount: 2 }));
    expect(api.markRead).toHaveBeenCalledOnceWith(scope, 'c1');
    expect(changed.at(-1)?.unreadCount).toBe(0);
    expect(summary.refresh).toHaveBeenCalledTimes(1);
  });

  it('marque aussi les messages découverts par une actualisation', async () => {
    const { component } = await create();
    api.markRead.calls.reset();
    component.load();
    expect(api.markRead).not.toHaveBeenCalled();
    api.messages.and.returnValue(of(pageOf([messageFixture('m3'), messageFixture('m2')])));
    component.load();
    expect(api.markRead).toHaveBeenCalledTimes(1);
  });

  it('envoie une seule fois et conserve le texte en cas d’échec', async () => {
    const { component } = await create();
    const response = new Subject<ReturnType<typeof messageFixture>>();
    api.reply.and.returnValue(response);
    component['draft'] = ' Merci ';
    component['send'](); component['send']();
    expect(api.reply).toHaveBeenCalledOnceWith(scope, 'c1', 'Merci', jasmine.any(String));
    response.error(new HttpErrorResponse({ status: 500 }));
    expect(component['draft']).toBe(' Merci ');
    api.reply.and.returnValue(of(messageFixture('m3', { mine: true })));
    component['send']();
    expect(component['draft']).toBe('');
    expect(component['ordered']().at(-1)?.id).toBe('m3');
  });

  it('retire la réponse d’une conversation close entre-temps', async () => {
    const { fixture, component, root } = await create();
    api.reply.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['draft'] = 'Bonjour'; component['send'](); await fixture.whenStable();
    expect(root.querySelector('textarea')).toBeNull();
    expect(root.textContent).toContain('Cette conversation est close');
  });

  it('garde la conversation ouverte si le tuteur n’est plus lié à l’élève', async () => {
    const { fixture, component, root } = await create();
    api.reply.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'CONVERSATION_GUARDIAN_UNREACHABLE' } })));
    component['draft'] = 'Bonjour'; component['send'](); await fixture.whenStable();
    expect(root.textContent).toContain('n’a plus accès à cet élève');
    expect(component['draft']).toBe('Bonjour');
    expect(root.querySelector('textarea')).not.toBeNull();
  });

  it('clôt après confirmation', async () => {
    const { component, changed } = await create();
    api.close.and.returnValue(of(null));
    component['close']();
    expect(api.close).toHaveBeenCalledOnceWith('school', 'c1');
    expect(changed.at(-1)?.closed).toBeTrue();
  });

  it('renvoie le même texte avec le même identifiant, puis en change', async () => {
    const { component } = await create();
    const sent = () => api.reply.calls.allArgs().map((args: unknown[]) => args[3]);
    api.reply.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component['draft'] = 'Merci'; component['send'](); component['send']();
    component['draft'] = 'Merci beaucoup'; component['send']();
    api.reply.and.returnValue(of(messageFixture('m3', { mine: true })));
    component['send']();
    component['draft'] = 'Merci beaucoup'; component['send']();
    const [first, retry, changed, changedRetry, after] = sent();
    expect(retry).toBe(first);
    expect(changed).not.toBe(first);
    expect(changedRetry).toBe(changed);
    expect(after).not.toBe(changed);
  });

  it('n’affiche pas deux fois un message déjà enregistré par le premier envoi', async () => {
    const { component } = await create();
    api.reply.and.returnValue(of(messageFixture('m1', { mine: true })));
    component['draft'] = 'Bonjour'; component['send']();
    expect(component['ordered']().filter(message => message.id === 'm1').length).toBe(1);
    expect(component['draft']).toBe('');
  });

  it('ne prend pas un identifiant réutilisé pour une conversation close', async () => {
    const { fixture, component, root } = await create();
    api.reply.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'CLIENT_MESSAGE_ID_REUSED' } })));
    component['draft'] = 'Bonjour'; component['send'](); component['send'](); await fixture.whenStable();
    expect(root.querySelector('textarea')).not.toBeNull();
    expect(component['error']()).toContain('Actualisez la conversation');
    expect(api.reply.calls.argsFor(1)[3]).not.toBe(api.reply.calls.argsFor(0)[3]);
  });
});
