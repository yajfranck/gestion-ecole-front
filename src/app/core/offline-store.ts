import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { AttendanceInput, AttendanceSheet } from '../models/attendance/attendance.model';
import { GradeScope, SaveScoresRequest, ScoreSheet } from '../models/grade/grade.model';
import { tokenClaims } from './auth-claims';
import { AuthService } from './auth.service';

const CACHE = 'gestion-ecole.offline-cache.v1:';
const SAVES = 'gestion-ecole.offline-saves.v1:';

/** Lectures : effacées avec l'onglet, car elles contiennent des noms et des notes. */
export const OFFLINE_CACHE_STORAGE = new InjectionToken<Storage | null>('OFFLINE_CACHE_STORAGE', {
  providedIn: 'root', factory: () => { try { return sessionStorage; } catch { return null; } }
});
/** Saisies à envoyer : gardées jusqu'à leur envoi, même après la fermeture du navigateur. */
export const OFFLINE_SAVES_STORAGE = new InjectionToken<Storage | null>('OFFLINE_SAVES_STORAGE', {
  providedIn: 'root', factory: () => { try { return localStorage; } catch { return null; } }
});

export interface AttendanceScope { establishmentId: string; academicYearId: string; classId: string; classroomId: string; date: string }

export type OfflineSave = { label: string; savedAt: string } & (
  | { kind: 'ATTENDANCE'; scope: AttendanceScope; entries: AttendanceInput[] }
  | ({ kind: 'GRADES'; scope: GradeScope; assessmentId: string } & SaveScoresRequest));

export function saveKey(save: OfflineSave): string {
  return save.kind === 'ATTENDANCE'
    ? ['ATTENDANCE', save.scope.establishmentId, save.scope.academicYearId, save.scope.classId, save.scope.classroomId, save.scope.date].join('/')
    : ['GRADES', save.scope.establishmentId, save.scope.academicYearId, save.assessmentId].join('/');
}

/** Le serveur n'a pas répondu ; toute autre erreur est une vraie réponse. */
export function unreachable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 502, 504].includes(error.status);
}

function byStudent<T extends { studentId: string }>(previous: T[], next: T[]): T[] {
  return [...new Map([...previous, ...next].map(item => [item.studentId, item])).values()];
}

/** Données de l'appareil pour travailler sans réseau, séparées par compte. */
@Injectable({ providedIn: 'root' })
export class OfflineStore {
  private readonly auth = inject(AuthService);
  private readonly cache = inject(OFFLINE_CACHE_STORAGE);
  private readonly storage = inject(OFFLINE_SAVES_STORAGE);
  private readonly owner = computed(() => {
    const subject = tokenClaims(this.auth.session()?.accessToken)['sub'];
    return typeof subject === 'string' && subject ? encodeURIComponent(subject) : null;
  });
  private readonly revision = signal(0);
  readonly offline = signal(typeof navigator !== 'undefined' && !navigator.onLine);
  readonly saves = computed(() => { this.revision(); return this.read(); });

  constructor() {
    effect(() => { if (!this.owner()) this.clearCache(); });
    globalThis.addEventListener?.('storage', event => { if (event.key?.startsWith(SAVES)) this.revision.update(value => value + 1); });
  }

  remember(url: string, body: unknown): void {
    const owner = this.owner();
    if (!owner || !this.cache) return;
    const value = JSON.stringify({ at: Date.now(), body });
    try { this.cache.setItem(CACHE + owner + ':' + url, value); }
    catch {
      // Stockage plein : les lectures anciennes valent moins que la dernière.
      this.clearCache();
      try { this.cache.setItem(CACHE + owner + ':' + url, value); } catch { /* Trop volumineux : cette page demandera le réseau. */ }
    }
  }

  /** Dernière réponse connue, complétée par les saisies pas encore envoyées. */
  recall(url: string): unknown {
    const body = this.cached(url)?.body ?? this.roster(url);
    if (!body) return null;
    if (/\/attendance\?/.test(url)) return this.withAttendance(body as AttendanceSheet);
    if (/\/scores$/.test(url)) return this.withScores(body as ScoreSheet, url);
    return body;
  }

  /** `false` si l'appareil ne peut rien garder : la saisie doit alors rester à l'écran. */
  add(save: OfflineSave): boolean {
    const key = saveKey(save);
    const previous = this.read().find(item => saveKey(item) === key);
    let merged = save;
    if (previous?.kind === 'ATTENDANCE' && save.kind === 'ATTENDANCE') merged = { ...save, entries: byStudent(previous.entries, save.entries) };
    else if (previous?.kind === 'GRADES' && save.kind === 'GRADES') merged = { ...save, scores: byStudent(previous.scores, save.scores) };
    return this.write([...this.read().filter(item => saveKey(item) !== key), merged]);
  }

  /** Retire la saisie envoyée, sauf si elle a été complétée pendant l'envoi. */
  remove(save: OfflineSave): void {
    const key = saveKey(save);
    this.write(this.read().filter(item => saveKey(item) !== key || item.savedAt !== save.savedAt));
  }

  replace(save: OfflineSave): boolean {
    return this.write(this.read().map(item => saveKey(item) === saveKey(save) ? save : item));
  }

  private withAttendance(sheet: AttendanceSheet): AttendanceSheet {
    const save = this.read().find(item => item.kind === 'ATTENDANCE' && item.scope.establishmentId === sheet.establishmentId && item.scope.academicYearId === sheet.academicYearId
      && item.scope.classId === sheet.schoolClassId && item.scope.classroomId === sheet.classroomId && item.scope.date === sheet.date);
    if (save?.kind !== 'ATTENDANCE') return sheet;
    const saved = new Map(save.entries.map(entry => [entry.studentId, entry]));
    return { ...sheet, entries: sheet.entries.map(entry => {
      const own = saved.get(entry.studentId);
      return own ? { ...entry, status: own.status, absenceJustified: own.absenceJustified, comment: own.comment } : entry;
    }) };
  }

  private withScores(sheet: ScoreSheet, url: string): ScoreSheet {
    const save = this.read().find(item => item.kind === 'GRADES' && url.endsWith(`/establishments/${item.scope.establishmentId}/school-years/${item.scope.academicYearId}/grades/assessments/${item.assessmentId}/scores`));
    if (save?.kind !== 'GRADES') return sheet;
    const saved = new Map(save.scores.map(score => [score.studentId, score]));
    return { ...sheet, scores: sheet.scores.map(row => ({ ...row, ...saved.get(row.studentId) })) };
  }

  /** Feuille jamais ouverte à cette date : la dernière liste d'élèves connue de la salle, sans pointage. */
  private roster(url: string): AttendanceSheet | null {
    const [path, query] = url.split('?');
    const params = new URLSearchParams(query);
    const [date, classroomId] = [params.get('date'), params.get('classroomId')];
    if (!path.endsWith('/attendance') || !date || !classroomId || !this.cache) return null;
    const prefix = `${CACHE}${this.owner()}:`;
    const latest = Array.from({ length: this.cache.length }, (_, index) => this.cache!.key(index))
      .filter((key): key is string => !!key?.startsWith(`${prefix}${path}?`) && new URLSearchParams(key.split('?')[1]).get('classroomId') === classroomId)
      .map(key => this.cached(key.slice(prefix.length))).filter(item => item !== null).sort((a, b) => b.at - a.at)[0];
    if (!latest) return null;
    const sheet = latest.body as AttendanceSheet;
    return { ...sheet, date, presentCount: 0, absentCount: 0, lateCount: 0, unreportedCount: sheet.entries.length,
      entries: sheet.entries.map(entry => ({ ...entry, status: 'NON_RENSEIGNE', absenceJustified: false, comment: null, createdBy: null, updatedBy: null, createdAt: null, updatedAt: null })) };
  }

  private cached(url: string): { at: number; body: unknown } | null {
    const owner = this.owner();
    if (!owner) return null;
    try { return JSON.parse(this.cache?.getItem(CACHE + owner + ':' + url) ?? 'null') as { at: number; body: unknown } | null; } catch { return null; }
  }

  private clearCache(): void {
    if (!this.cache) return;
    try {
      Array.from({ length: this.cache.length }, (_, index) => this.cache!.key(index)).filter(key => key?.startsWith(CACHE)).forEach(key => this.cache!.removeItem(key!));
    } catch { /* Stockage indisponible : rien à effacer. */ }
  }

  private read(): OfflineSave[] {
    const owner = this.owner();
    if (!owner) return [];
    try {
      const values: unknown = JSON.parse(this.storage?.getItem(SAVES + owner) ?? '[]');
      return Array.isArray(values) ? values as OfflineSave[] : [];
    } catch { return []; }
  }

  private write(saves: OfflineSave[]): boolean {
    const owner = this.owner();
    if (!owner || !this.storage) return false;
    try {
      if (saves.length) this.storage.setItem(SAVES + owner, JSON.stringify(saves));
      else this.storage.removeItem(SAVES + owner);
    } catch { return false; }
    this.revision.update(value => value + 1);
    return true;
  }
}
