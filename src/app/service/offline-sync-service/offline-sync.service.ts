import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom, Subject } from 'rxjs';
import { ONLINE_ONLY } from '../../core/offline.interceptor';
import { OfflineSave, OfflineStore, saveKey, unreachable } from '../../core/offline-store';
import { ATTENDANCE_STATUS_LABELS, AttendanceSheet } from '../../models/attendance/attendance.model';
import { ScoreSheet } from '../../models/grade/grade.model';
import { environment } from '../../../environments/environment';
import { apiErrorCode } from '../../shared/api-error';
import { formatGrade, gradeError } from '../../shared/grade-format';

export interface SaveDifference { name: string; mine: string; server: string }
/** `rebased` : la même saisie, fondée sur l'état actuel du serveur. */
export type SaveProblem = { message: string; differences: SaveDifference[]; rebased: OfflineSave | null };

const RETRY_MS = 30_000;

/** Envoie les saisies faites hors ligne. Le serveur garde le dernier mot : rien n'est écrasé sans accord. */
@Injectable({ providedIn: 'root' })
export class OfflineSyncService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(OfflineStore);
  private readonly online = new HttpContext().set(ONLINE_ONLY, true);
  private running = false;
  private readonly problems = signal<Readonly<Record<string, SaveProblem>>>({});
  readonly sending = signal(false);
  readonly items = computed(() => this.store.saves().map(save => ({ save, key: saveKey(save), problem: this.problems()[saveKey(save)] ?? null })));
  readonly waiting = computed(() => this.items().filter(item => !item.problem));
  /** Clé d'une saisie que le serveur vient d'accepter. */
  readonly sent = new Subject<string>();

  constructor() {
    const flush = () => void this.flush();
    globalThis.addEventListener('online', flush);
    const timer = setInterval(() => { if (this.waiting().length) flush(); }, RETRY_MS);
    inject(DestroyRef).onDestroy(() => { globalThis.removeEventListener('online', flush); clearInterval(timer); });
    // Saisies retrouvées à la connexion, ou serveur de nouveau joignable.
    effect(() => { if (this.waiting().length && !this.store.offline()) untracked(flush); });
  }

  async flush(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.sending.set(true);
    try {
      for (const { save, key } of this.waiting()) if (!await this.send(save, key)) break;
    } finally { this.running = false; this.sending.set(false); }
  }

  /** Remplace la valeur du serveur par la saisie, après accord de l'utilisateur. */
  replace(key: string): void {
    const rebased = this.problems()[key]?.rebased;
    if (rebased) this.store.replace(rebased);
    this.forget(key);
    void this.flush();
  }

  discard(save: OfflineSave): void {
    this.store.remove(save);
    this.forget(saveKey(save));
  }

  /** `false` quand le serveur reste injoignable : inutile d'essayer les suivantes. */
  private async send(save: OfflineSave, key: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.put(this.writeUrl(save), this.body(save), { context: this.online }));
    } catch (error) {
      if (unreachable(error) || !(error instanceof HttpErrorResponse) || error.status === 401) return false;
      const problem = await this.examine(save, error);
      if (problem === 'UNREACHABLE') return false;
      if (problem) { this.problems.update(values => ({ ...values, [key]: problem })); return true; }
    }
    this.store.remove(save);
    this.sent.next(key);
    return true;
  }

  /** `null` quand le serveur contient déjà la saisie : l'envoi avait abouti, seule sa réponse s'était perdue. */
  private async examine(save: OfflineSave, error: HttpErrorResponse): Promise<SaveProblem | null | 'UNREACHABLE'> {
    if (error.status !== 409 || (save.kind === 'GRADES' && apiErrorCode(error) !== 'SCORES_CHANGED')) return { message: gradeError(error), differences: [], rebased: null };
    let result: { differences: SaveDifference[]; rebased: OfflineSave };
    try {
      result = save.kind === 'ATTENDANCE'
        ? this.compareAttendance(save, await firstValueFrom(this.http.get<AttendanceSheet>(this.readUrl(save), { context: this.online })))
        : this.compareScores(save, await firstValueFrom(this.http.get<ScoreSheet>(this.readUrl(save), { context: this.online })));
    } catch (failure) { return unreachable(failure) ? 'UNREACHABLE' : { message: gradeError(failure), differences: [], rebased: null }; }
    return result.differences.length ? { message: 'Quelqu’un a enregistré d’autres valeurs entre-temps.', ...result } : null;
  }

  private compareAttendance(save: Extract<OfflineSave, { kind: 'ATTENDANCE' }>, sheet: AttendanceSheet) {
    const current = new Map(sheet.entries.map(entry => [entry.studentId, entry]));
    const describe = (value: { status: keyof typeof ATTENDANCE_STATUS_LABELS; absenceJustified: boolean; comment: string | null }) =>
      [ATTENDANCE_STATUS_LABELS[value.status], value.absenceJustified ? 'justifiée' : '', value.comment?.trim() ?? ''].filter(Boolean).join(', ');
    const differences = save.entries.flatMap(entry => {
      const server = current.get(entry.studentId);
      if (!server) return [{ name: 'Élève absent de la liste', mine: describe(entry), server: '—' }];
      const [mine, theirs] = [describe(entry), describe(server)];
      return mine === theirs ? [] : [{ name: `${server.lastName} ${server.firstName}`, mine, server: theirs }];
    });
    const entries = save.entries.filter(entry => current.has(entry.studentId)).map(({ studentId, status, absenceJustified, comment }) => {
      const updatedAt = current.get(studentId)!.updatedAt;
      return { studentId, status, absenceJustified, comment, ...(updatedAt ? { expectedUpdatedAt: updatedAt } : {}) };
    });
    return { differences, rebased: { ...save, entries } };
  }

  private compareScores(save: Extract<OfflineSave, { kind: 'GRADES' }>, sheet: ScoreSheet) {
    const current = new Map(sheet.scores.map(row => [row.studentId, row]));
    const describe = (value: { score: number | null; absent: boolean }) => value.absent ? 'Absent' : formatGrade(value.score);
    const differences = save.scores.flatMap(score => {
      const server = current.get(score.studentId);
      if (!server) return [{ name: 'Élève absent de la liste', mine: describe(score), server: '—' }];
      return describe(score) === describe(server) ? [] : [{ name: `${server.lastName} ${server.firstName}`, mine: describe(score), server: describe(server) }];
    });
    return { differences, rebased: { ...save, expectedVersion: sheet.assessment.version, scores: save.scores.filter(score => current.has(score.studentId)) } };
  }

  private forget(key: string): void { this.problems.update(({ [key]: _removed, ...rest }) => rest); }

  private body(save: OfflineSave): object {
    return save.kind === 'ATTENDANCE' ? { classroomId: save.scope.classroomId, entries: save.entries } : { expectedVersion: save.expectedVersion, scores: save.scores };
  }

  private writeUrl(save: OfflineSave): string { return save.kind === 'ATTENDANCE' ? `${this.attendanceUrl(save.scope)}/${save.scope.date}` : this.readUrl(save); }

  private readUrl(save: OfflineSave): string {
    if (save.kind === 'ATTENDANCE') return `${this.attendanceUrl(save.scope)}?date=${save.scope.date}&classroomId=${save.scope.classroomId}`;
    return `${environment.apiUrl}/establishments/${save.scope.establishmentId}/school-years/${save.scope.academicYearId}/grades/assessments/${save.assessmentId}/scores`;
  }

  private attendanceUrl(scope: { establishmentId: string; academicYearId: string; classId: string }): string {
    return `${environment.apiUrl}/establishments/${scope.establishmentId}/school-years/${scope.academicYearId}/classes/${scope.classId}/attendance`;
  }
}
