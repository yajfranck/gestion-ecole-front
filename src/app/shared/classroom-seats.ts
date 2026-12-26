import type { Classroom } from '../models/classroom/classroom.model';

/** « Sixième A · Campus Nord · 22/30 · 8 places libres », à partir des seuls nombres du serveur ; campus sur demande. */
export function classroomSeatsLabel(room: Classroom, withCampus = false): string {
  const name = withCampus && room.campusName ? `${room.name} · ${room.campusName}` : room.name;
  if (room.occupiedSeats == null || room.remainingSeats == null) return `${name} · ${room.maxStudents} places`;
  const free = room.remainingSeats === 0 ? 'complète' : `${room.remainingSeats} place${room.remainingSeats > 1 ? 's' : ''} libre${room.remainingSeats > 1 ? 's' : ''}`;
  return `${name} · ${room.occupiedSeats}/${room.maxStudents} · ${free}`;
}

/** Sans nombre serveur, on ne bloque pas : le serveur reste juge de la capacité. */
export function classroomFull(room: Classroom): boolean {
  return room.remainingSeats != null && room.remainingSeats <= 0;
}
