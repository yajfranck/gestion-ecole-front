import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { conversationFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { GuardianConversationsComponent } from './guardian-conversations.component';

describe('GuardianConversationsComponent', () => {
  const api = jasmine.createSpyObj('ConversationService', ['list', 'messages']);
  const guardians = jasmine.createSpyObj('GuardianService', ['getMyChildren']);
  async function create() {
    api.list.and.returnValue(of(pageOf([conversationFixture()])));
    api.messages.and.returnValue(of(pageOf([])));
    TestBed.configureTestingModule({ imports: [GuardianConversationsComponent], providers: [provideZonelessChangeDetection(), { provide: ConversationService, useValue: api }, { provide: GuardianService, useValue: guardians }, { provide: CommunicationSummaryService, useValue: { refresh: () => undefined } }] });
    const fixture = TestBed.createComponent(GuardianConversationsComponent);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('lit la boîte du tuteur et permet de répondre, jamais de clore', async () => {
    guardians.getMyChildren.and.returnValue(of([{ id: 'ada', establishmentId: 'school', firstName: 'Ada', lastName: 'Exemple' }]));
    const { fixture, root } = await create();
    expect(api.list).toHaveBeenCalledWith({ guardian: true }, null, 0);
    root.querySelector<HTMLButtonElement>('app-conversation-board li button')!.click(); await fixture.whenStable();
    expect(root.querySelector('textarea')).toBeTruthy();
    expect([...root.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Clore')).toBeFalse();
  });

  it('bloque la création sans enfant lié ou après une erreur', async () => {
    guardians.getMyChildren.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { fixture, root } = await create();
    expect(root.textContent).toContain('Impossible de charger vos enfants');
    expect(root.querySelector<HTMLButtonElement>('.btn-primary')?.disabled).toBeTrue();
    guardians.getMyChildren.and.returnValue(of([]));
    fixture.componentInstance['loadChildren'](); await fixture.whenStable();
    expect(root.textContent).toContain('Aucun enfant n’est lié');
  });
});
