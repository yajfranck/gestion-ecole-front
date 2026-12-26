import type { GuardianRemoteSession } from '../models/remote-session/remote-session.model';

export function remoteSessionFixture(changes: Partial<GuardianRemoteSession> = {}): GuardianRemoteSession {
  return { id: 's1', establishmentId: 'school', academicYearId: 'year', schoolClassId: 'c6', schoolClassName: '6e', subjectId: 'math', subjectName: 'Mathématiques', teacherId: 't1', teacherName: 'Paul Exemple',
    title: 'Fractions', instructions: null, startsAt: '2027-01-15T09:00:00Z', durationMinutes: 60, meetingUrl: 'https://visio.exemple.test/salle', replayUrl: null, status: 'SCHEDULED', phase: 'UPCOMING',
    createdBy: 'paul', createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z', participationStatus: null, ...changes };
}
