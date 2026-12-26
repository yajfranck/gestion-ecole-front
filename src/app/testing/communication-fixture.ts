import type { Announcement, ReceivedAnnouncement } from '../models/communication/announcement.model';
import type { Conversation, ConversationMessage } from '../models/communication/conversation.model';

export function announcementFixture(changes: Partial<Announcement> = {}): Announcement {
  return { id: 'a1', establishmentId: 'school', academicYearId: null, title: 'Réunion', body: 'Samedi à 9 h.', audience: 'ALL', schoolClassIds: [], status: 'DRAFT', publishedAt: null, expiresAt: null,
    createdBy: 'direction', createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z', readCount: 0, recipientCount: 0, ...changes };
}

export function receivedAnnouncementFixture(changes: Partial<ReceivedAnnouncement> = {}): ReceivedAnnouncement {
  return { id: 'a1', establishmentId: 'school', establishmentName: 'École Exemple', title: 'Réunion', body: 'Samedi à 9 h.', publishedAt: '2026-12-01T08:00:00Z', read: false, ...changes };
}

export function conversationFixture(changes: Partial<Conversation> = {}): Conversation {
  return { id: 'c1', establishmentId: 'school', establishmentName: 'École Exemple', kind: 'SCHOOL_GUARDIAN', subject: 'Cantine', studentId: 'ada', studentName: 'Ada Exemple', guardianName: 'Awa Exemple',
    participantNames: [], lastMessageAt: '2026-12-01T08:00:00Z', lastMessagePreview: 'Bonjour', unreadCount: 0, closed: false, ...changes };
}

export function messageFixture(id: string, changes: Partial<ConversationMessage> = {}): ConversationMessage {
  return { id, senderName: 'Awa Exemple', mine: false, fromSchool: false, body: `Message ${id}`, sentAt: '2026-12-01T08:00:00Z', ...changes };
}
