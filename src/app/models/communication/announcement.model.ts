export type AnnouncementAudience = 'ALL' | 'STAFF' | 'GUARDIANS';
export type AnnouncementStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Announcement {
  id: string;
  establishmentId: string;
  /** Renseignée uniquement lorsque l'annonce vise des classes. */
  academicYearId: string | null;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  schoolClassIds: string[];
  status: AnnouncementStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  readCount: number;
  recipientCount: number;
}

/** Des classes ciblées exigent une année et l'audience GUARDIANS. */
export type AnnouncementRequest = Pick<Announcement, 'title' | 'body' | 'audience' | 'academicYearId' | 'schoolClassIds' | 'expiresAt'> & {
  /** Nécessaire pour effacer la date : en modification, un champ nul reste inchangé. */
  clearExpiresAt?: true;
};

/** Annonce vue par un destinataire. */
export interface ReceivedAnnouncement {
  id: string;
  establishmentId: string;
  establishmentName: string;
  title: string;
  body: string;
  publishedAt: string;
  read: boolean;
}

export interface CommunicationSummary {
  unreadAnnouncements: number;
  unreadMessages: number;
}

export const ANNOUNCEMENT_STATUS_LABELS: Readonly<Record<AnnouncementStatus, string>> = {
  DRAFT: 'Brouillon', PUBLISHED: 'Publiée', ARCHIVED: 'Archivée'
};

export const ANNOUNCEMENT_AUDIENCE_LABELS: Readonly<Record<AnnouncementAudience, string>> = {
  ALL: 'Toute l’école', STAFF: 'Personnel', GUARDIANS: 'Tuteurs'
};
