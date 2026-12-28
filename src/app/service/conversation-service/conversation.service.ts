import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  Conversation, ConversationKind, ConversationMessage, ConversationRecipients, ConversationScope,
  CreateConversationRequest, CreateGuardianConversationRequest
} from '../../models/communication/conversation.model';
import { Page } from '../../models/page/page.model';

@Injectable({ providedIn: 'root' })
export class ConversationService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  list(scope: ConversationScope, kind: ConversationKind | null, page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<Conversation>>(this.base(scope), { params: { ...(kind && 'establishmentId' in scope ? { kind } : {}), page, size } });
  }

  create(establishmentId: string, request: CreateConversationRequest) {
    return this.http.post<Conversation>(this.base({ establishmentId }), request);
  }

  createAsGuardian(request: CreateGuardianConversationRequest) {
    return this.http.post<Conversation>(this.base({ guardian: true }), request);
  }

  /** Messages du plus récent au plus ancien. */
  messages(scope: ConversationScope, id: string, page = 0, size = 20) {
    return this.http.get<Page<ConversationMessage>>(`${this.base(scope)}/${id}/messages`, { params: { page, size } });
  }

  reply(scope: ConversationScope, id: string, body: string, clientMessageId: string) {
    return this.http.post<ConversationMessage>(`${this.base(scope)}/${id}/messages`, { body, clientMessageId });
  }

  markRead(scope: ConversationScope, id: string) {
    return this.http.post<void>(`${this.base(scope)}/${id}/read`, null);
  }

  close(establishmentId: string, id: string) {
    return this.http.post<Conversation>(`${this.base({ establishmentId })}/${id}/close`, null);
  }

  recipients(establishmentId: string, search: string) {
    return this.http.get<ConversationRecipients>(`${this.base({ establishmentId })}/recipients`, { params: { search } });
  }

  private base(scope: ConversationScope) {
    return 'establishmentId' in scope ? `${this.api}/establishments/${scope.establishmentId}/conversations` : `${this.api}/guardians/me/conversations`;
  }
}
