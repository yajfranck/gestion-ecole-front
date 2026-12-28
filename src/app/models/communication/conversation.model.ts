export type ConversationKind = 'SCHOOL_GUARDIAN' | 'INTERNAL';

export interface Conversation {
  id: string;
  establishmentId: string;
  establishmentName: string;
  kind: ConversationKind;
  subject: string;
  studentId: string | null;
  studentName: string | null;
  guardianName: string | null;
  participantNames: string[];
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadCount: number;
  closed: boolean;
}

export interface ConversationMessage {
  id: string;
  senderName: string;
  mine: boolean;
  fromSchool: boolean;
  body: string;
  sentAt: string;
}

/** Boîte de l'école, ou boîte personnelle du tuteur connecté. */
export type ConversationScope = { establishmentId: string } | { guardian: true };

export interface CreateConversationRequest {
  /** Le même pour un renvoi du même message : le serveur ne l'enregistre qu'une fois. */
  clientMessageId?: string;
  kind: ConversationKind;
  subject: string;
  body: string;
  studentId?: string;
  guardianId?: string;
  employeeIds?: string[];
}

export interface CreateGuardianConversationRequest {
  clientMessageId?: string;
  establishmentId: string;
  studentId: string;
  subject: string;
  body: string;
}

export interface EmployeeRecipient { id: string; name: string; position: string; }
export interface GuardianRecipient { guardianId: string; guardianName: string; studentId: string; studentName: string; }
export interface ConversationRecipients { employees: EmployeeRecipient[]; guardians: GuardianRecipient[]; }
