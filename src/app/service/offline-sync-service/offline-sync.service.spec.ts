import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth.service';
import { offlineInterceptor } from '../../core/offline.interceptor';
import { OFFLINE_CACHE_STORAGE, OFFLINE_SAVES_STORAGE, OfflineSave, OfflineStore, saveKey } from '../../core/offline-store';
import { AttendanceSheet } from '../../models/attendance/attendance.model';
import { environment } from '../../../environments/environment';
import { OfflineSyncService } from './offline-sync.service';

function memory(): Storage {
  const values = new Map<string, string>();
  return { get length() { return values.size; }, key: index => [...values.keys()][index] ?? null, getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); }, clear: () => values.clear() };
}
const token = (sub: string) => `h.${btoa(JSON.stringify({ sub }))}.s`;

describe('Travail hors ligne', () => {
  const base = `${environment.apiUrl}/establishments/e/school-years/y/classes/c/attendance`;
  const url = (date: string) => `${base}?date=${date}&classroomId=r`;
  const row = (studentId: string, status: string, updatedAt: string | null = null) => ({ studentId, studentNumber: studentId, firstName: 'Awa', lastName: `NGO ${studentId}`, status, absenceJustified: false, comment: null, createdBy: null, updatedBy: null, createdAt: null, updatedAt });
  const sheet = (date: string, entries = [row('1', 'NON_RENSEIGNE'), row('2', 'PRESENT', 'v1')]) => ({ establishmentId: 'e', academicYearId: 'y', schoolClassId: 'c', classroomId: 'r', date, presentCount: 1, absentCount: 0, lateCount: 0, unreportedCount: 1, entries }) as AttendanceSheet;
  const save: OfflineSave = { kind: 'ATTENDANCE', label: 'Appel', savedAt: '2026-10-16T08:00:00Z', scope: { establishmentId: 'e', academicYearId: 'y', classId: 'c', classroomId: 'r', date: '2026-10-16' },
    entries: [{ studentId: '1', status: 'ABSENT', absenceJustified: false, comment: null }] };
  const session = signal<{ accessToken: string } | null>(null);
  let http: HttpTestingController;
  let store: OfflineStore;
  let saves: Storage;

  beforeEach(() => {
    session.set({ accessToken: token('awa') });
    saves = memory();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(withInterceptors([offlineInterceptor])), provideHttpClientTesting(),
      { provide: AuthService, useValue: { session } }, { provide: OFFLINE_CACHE_STORAGE, useValue: memory() }, { provide: OFFLINE_SAVES_STORAGE, useValue: saves }] });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(OfflineStore);
    store.offline.set(false);
  });
  afterEach(() => http.verify());

  const drop = (target: string) => http.expectOne(target).error(new ProgressEvent('error'));
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  async function read(date: string, reply?: AttendanceSheet) {
    let result: AttendanceSheet | null = null;
    TestBed.inject(HttpClient).get<AttendanceSheet>(url(date)).subscribe({ next: value => { result = value; }, error: () => undefined });
    if (reply) http.expectOne(url(date)).flush(reply); else drop(url(date));
    return result as AttendanceSheet | null;
  }

  it('relit hors ligne la dernière feuille, avec la saisie en attente', async () => {
    await read('2026-10-16', sheet('2026-10-16'));
    store.add(save);
    const offline = await read('2026-10-16');
    expect(offline!.entries.map(entry => entry.status)).toEqual(['ABSENT', 'PRESENT']);
    expect(store.offline()).toBeTrue();
  });

  it('ouvre une feuille vierge à une date jamais consultée, sans reprendre les pointages', async () => {
    await read('2026-10-15', sheet('2026-10-15'));
    const offline = await read('2026-10-16');
    expect(offline!.date).toBe('2026-10-16');
    expect(offline!.entries.map(entry => [entry.studentId, entry.status, entry.updatedAt])).toEqual([['1', 'NON_RENSEIGNE', null], ['2', 'NON_RENSEIGNE', null]]);
  });

  it('sépare les comptes et efface les lectures à la déconnexion', async () => {
    await read('2026-10-16', sheet('2026-10-16'));
    store.add(save);
    session.set(null);
    TestBed.tick();
    session.set({ accessToken: token('autre') });
    expect(store.saves()).toEqual([]);
    expect(await read('2026-10-16')).toBeNull();
    session.set({ accessToken: token('awa') });
    expect(store.saves().length).toBe(1);
    expect(await read('2026-10-16')).toBeNull();
  });

  it('complète une saisie en attente au lieu de la remplacer', () => {
    store.add(save);
    store.add({ ...save, savedAt: 'plus tard', entries: [{ studentId: '2', status: 'LATE', absenceJustified: false, comment: null, expectedUpdatedAt: 'v1' }] } as OfflineSave);
    expect((store.saves()[0] as { entries: { studentId: string }[] }).entries.map(entry => entry.studentId)).toEqual(['1', '2']);
  });

  it('garde la saisie tant que le serveur est injoignable, puis l’envoie', async () => {
    const sync = TestBed.inject(OfflineSyncService);
    const sent: string[] = [];
    sync.sent.subscribe(key => sent.push(key));
    store.add(save);
    void sync.flush();
    drop(`${base}/2026-10-16`);
    await settle();
    expect(store.saves().length).toBe(1);
    void sync.flush();
    const request = http.expectOne(`${base}/2026-10-16`);
    expect(request.request.body).toEqual({ classroomId: 'r', entries: [{ studentId: '1', status: 'ABSENT', absenceJustified: false, comment: null }] });
    request.flush(sheet('2026-10-16'));
    await settle();
    expect(store.saves()).toEqual([]);
    expect(sent).toEqual([saveKey(save)]);
  });

  it('considère comme envoyée une saisie déjà présente sur le serveur', async () => {
    const sync = TestBed.inject(OfflineSyncService);
    store.add(save);
    void sync.flush();
    http.expectOne(`${base}/2026-10-16`).flush({}, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(url('2026-10-16')).flush(sheet('2026-10-16', [row('1', 'ABSENT', 'v2')]));
    await settle();
    expect(store.saves()).toEqual([]);
  });

  it('n’écrase une valeur différente qu’après accord', async () => {
    const sync = TestBed.inject(OfflineSyncService);
    store.add(save);
    void sync.flush();
    http.expectOne(`${base}/2026-10-16`).flush({}, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(url('2026-10-16')).flush(sheet('2026-10-16', [row('1', 'PRESENT', 'v2')]));
    await settle();
    expect(sync.items()[0].problem!.differences).toEqual([{ name: 'NGO 1 Awa', mine: 'Absent', server: 'Présent' }]);
    void sync.flush();
    http.expectNone(`${base}/2026-10-16`);
    sync.replace(saveKey(save));
    const request = http.expectOne(`${base}/2026-10-16`);
    expect(request.request.body.entries).toEqual([{ studentId: '1', status: 'ABSENT', absenceJustified: false, comment: null, expectedUpdatedAt: 'v2' }]);
    request.flush(sheet('2026-10-16'));
    await settle();
    expect(store.saves()).toEqual([]);
  });

  it('ne prend pas une copie locale pour la réponse du serveur pendant un conflit', async () => {
    await read('2026-10-16', sheet('2026-10-16'));
    const sync = TestBed.inject(OfflineSyncService);
    store.add(save);
    void sync.flush();
    http.expectOne(`${base}/2026-10-16`).flush({}, { status: 409, statusText: 'Conflict' });
    await settle();
    drop(url('2026-10-16'));
    await settle();
    expect(store.saves().length).toBe(1);
  });
});
