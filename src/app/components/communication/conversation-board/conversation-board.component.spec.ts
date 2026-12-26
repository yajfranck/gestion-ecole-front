import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { conversationFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { ConversationBoardComponent } from './conversation-board.component';

describe('ConversationBoardComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['list', 'messages', 'markRead']);
  async function create(items = [conversationFixture({ unreadCount: 2 })]) {
    api.list.calls.reset();
    api.list.and.returnValue(of(pageOf(items)));
    api.messages.and.returnValue(of(pageOf([])));
    api.markRead.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [ConversationBoardComponent], providers: [provideZonelessChangeDetection(), { provide: ConversationService, useValue: api }, { provide: CommunicationSummaryService, useValue: { refresh: () => undefined } }] });
    const fixture = TestBed.createComponent(ConversationBoardComponent);
    fixture.componentRef.setInput('scope', { establishmentId: 'school' });
    fixture.componentRef.setInput('kind', 'SCHOOL_GUARDIAN');
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('ouvre le fil et efface son compteur dans la liste', async () => {
    const { fixture, root } = await create();
    expect(root.textContent).toContain('2 non lus');
    expect(root.textContent).toContain('Awa Exemple · Ada Exemple');
    root.querySelector<HTMLButtonElement>('li button')!.click(); await fixture.whenStable();
    expect(root.querySelector('app-conversation-thread')).toBeTruthy();
    expect(root.textContent).not.toContain('non lus');
  });

  it('ferme le fil et recharge la liste au changement de boîte', async () => {
    const { fixture, root } = await create();
    root.querySelector<HTMLButtonElement>('li button')!.click(); await fixture.whenStable();
    fixture.componentRef.setInput('kind', 'INTERNAL'); await fixture.whenStable();
    expect(api.list).toHaveBeenCalledWith({ establishmentId: 'school' }, 'INTERNAL', 0);
    expect(root.querySelector('app-conversation-thread')).toBeNull();
  });

  it('affiche d’emblée la conversation créée et l’état vide', async () => {
    const { fixture, root } = await create([]);
    expect(root.textContent).toContain('Aucune conversation');
    fixture.componentRef.setInput('opened', conversationFixture({ id: 'c9', subject: 'Nouvelle' })); await fixture.whenStable();
    expect(root.querySelector('app-conversation-thread')?.textContent).toContain('Nouvelle');
  });
});
