import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { conversationFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { ConversationWorkspaceComponent } from './conversation-workspace.component';

describe('ConversationWorkspaceComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['list', 'messages', 'markRead']);
  async function create(permissions: string[], access = providePermissionFixture(permissions)) {
    api.list.calls.reset();
    api.list.and.returnValue(of(pageOf([])));
    api.messages.and.returnValue(of(pageOf([])));
    TestBed.configureTestingModule({ imports: [ConversationWorkspaceComponent], providers: [provideZonelessChangeDetection(), access,
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ establishmentId: 'school' })) } },
      { provide: ConversationService, useValue: api }, { provide: CommunicationSummaryService, useValue: { refresh: () => undefined } }] });
    const fixture = TestBed.createComponent(ConversationWorkspaceComponent);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('sépare les échanges avec les tuteurs et les échanges internes', async () => {
    const { fixture, root } = await create(['can_conversation_read']);
    expect(api.list).toHaveBeenCalledOnceWith({ establishmentId: 'school' }, 'SCHOOL_GUARDIAN', 0);
    [...root.querySelectorAll<HTMLButtonElement>('.tab')][1].click(); await fixture.whenStable();
    expect(api.list).toHaveBeenCalledWith({ establishmentId: 'school' }, 'INTERNAL', 0);
    expect(root.textContent).not.toContain('Nouvelle conversation');
  });

  it('n’interroge pas la messagerie pour un compte plateforme extérieur à l’école', async () => {
    const { root } = await create([], providePermissionFixture(['can_conversation_read', 'can_conversation_create'], [], ['can_conversation_read', 'can_conversation_create'], true));
    expect(api.list).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Seuls les employés actifs');
    expect(root.textContent).not.toContain('Nouvelle conversation');
  });

  it('ouvre la conversation créée dans son onglet, sans réponse si le droit manque', async () => {
    const { fixture, root } = await create(['can_conversation_read', 'can_conversation_create']);
    fixture.componentInstance['onCreated'](conversationFixture({ kind: 'INTERNAL', subject: 'Conseil de classe', participantNames: ['Paul Exemple'] }));
    await fixture.whenStable();
    expect(root.querySelector('app-conversation-thread')?.textContent).toContain('Conseil de classe');
    expect(root.querySelector('textarea')).toBeNull();
    fixture.componentInstance['selectKind']('SCHOOL_GUARDIAN'); await fixture.whenStable();
    expect(root.querySelector('app-conversation-thread')).toBeNull();
  });
});
