import { localDateKey } from '../../shared/date-range';
import { secureExternalUrl } from '../../shared/external-link';

export type RemoteSessionStatus = 'SCHEDULED' | 'CANCELLED';
export type RemoteSessionPhase = 'UPCOMING' | 'LIVE' | 'PAST';
export type ParticipationStatus = 'PRESENT' | 'ABSENT';

export interface RemoteSessionScope { establishmentId: string; academicYearId: string; }

/** Séance de visioconférence tenue sur un service externe ; `startsAt` est un instant UTC. */
export interface RemoteSession extends RemoteSessionScope {
  id: string;
  schoolClassId: string;
  schoolClassName: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  title: string;
  instructions: string | null;
  startsAt: string;
  durationMinutes: number;
  meetingUrl: string;
  replayUrl: string | null;
  status: RemoteSessionStatus;
  phase: RemoteSessionPhase;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Séance vue par un tuteur, avec la participation de son enfant. */
export interface GuardianRemoteSession extends RemoteSession {
  participationStatus: ParticipationStatus | null;
}

export interface CreateRemoteSessionRequest {
  schoolClassId: string;
  subjectId: string;
  teacherId: string;
  title: string;
  instructions: string | null;
  startsAt: string;
  durationMinutes: number;
  meetingUrl: string;
  notifyGuardians: boolean;
}

/** Un champ absent ou nul reste inchangé ; un texte vide efface `instructions` ou `replayUrl`. */
export type UpdateRemoteSessionRequest = Partial<Omit<CreateRemoteSessionRequest, 'schoolClassId'> & { replayUrl: string }>;

export interface RemoteSessionParticipation {
  studentId: string;
  studentNumber: string;
  studentName: string;
  status: ParticipationStatus | null;
}

export const REMOTE_SESSION_PHASE_LABELS: Readonly<Record<RemoteSessionPhase, string>> = {
  UPCOMING: 'À venir', LIVE: 'En cours', PAST: 'Terminée'
};

export const PARTICIPATION_LABELS: Readonly<Record<ParticipationStatus, string>> = { PRESENT: 'Présent', ABSENT: 'Absent' };

/** Dates incluses : depuis aujourd'hui (la plus proche d'abord), ou jusqu'à hier (la plus récente d'abord). */
export function remoteSessionPeriod(past: boolean, today = new Date()): { from: string } | { to: string } {
  if (!past) return { from: localDateKey(today) };
  return { to: localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)) };
}

export function remoteSessionTone(session: Pick<RemoteSession, 'status' | 'phase'>): string {
  if (session.status === 'CANCELLED') return 'status-danger';
  return session.phase === 'LIVE' ? 'status-success' : session.phase === 'UPCOMING' ? 'status-info' : 'status-neutral';
}

/** Lien de visioconférence, seulement tant que la séance peut être rejointe. */
export function remoteSessionJoinUrl(session: Pick<RemoteSession, 'status' | 'phase' | 'meetingUrl'>): string | null {
  return session.status === 'SCHEDULED' && session.phase !== 'PAST' ? secureExternalUrl(session.meetingUrl) : null;
}
