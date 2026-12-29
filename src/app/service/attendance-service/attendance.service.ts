import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';
import { environment } from '../../../environments/environment';
import { AttendanceHistoryEntry, AttendanceInput, AttendanceSheet } from '../../models/attendance/attendance.model';

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpClient);

  getSheet(establishmentId: string, academicYearId: string, schoolClassId: string, date: string, classroomId?: string) {
    return this.http.get<AttendanceSheet>(`${this.base(establishmentId, academicYearId)}/classes/${schoolClassId}/attendance`, {
      params: { date, ...(classroomId ? { classroomId } : {}) }
    });
  }

  save(establishmentId: string, academicYearId: string, schoolClassId: string, date: string, classroomId: string, entries: AttendanceInput[]) {
    return this.http.put<AttendanceSheet>(`${this.base(establishmentId, academicYearId)}/classes/${schoolClassId}/attendance/${date}`, { classroomId, entries });
  }

  /** Pointages d'un élève, du plus récent au plus ancien, paginés par le serveur. */
  searchHistory(establishmentId: string, academicYearId: string, studentId: string, range: { from: string; to: string }, page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<AttendanceHistoryEntry>>(`${this.base(establishmentId, academicYearId)}/students/${studentId}/attendance/search`,
      { params: { ...range, page, size } });
  }

  private base(establishmentId: string, academicYearId: string): string {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}`;
  }
}