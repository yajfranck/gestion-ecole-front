import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Admission, AdmissionDetail, AdmissionDetails, AdmissionDocument, AdmissionFile, AdmissionSchool, AdmissionSchoolDetail, AdmissionStatus, ParentRegistration, PendingAdmission } from '../../models/admission/admission.model';
import { EstablishmentType } from '../../models/establishment/establishment.model';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';

@Injectable({ providedIn: 'root' })
export class AdmissionService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;
  private readonly mine = `${environment.apiUrl}/parent/admission-requests`;

  register(request: ParentRegistration) { return this.http.post<void>(`${this.api}/parent-registrations`, request); }
  confirmRegistration(request: { token: string; password: string }) { return this.http.post<void>(`${this.api}/parent-registrations/confirm`, request); }

  schools(type: EstablishmentType | '', search: string, page = 0) {
    return this.http.get<Page<AdmissionSchool>>(`${this.api}/parent/admission-schools`, { params: { ...(type ? { type } : {}), ...(search ? { search } : {}), page, size: DEFAULT_PAGE_SIZE } });
  }
  school(id: string) { return this.http.get<AdmissionSchoolDetail>(`${this.api}/parent/admission-schools/${id}`); }

  listMine(page = 0) { return this.http.get<Page<Admission>>(this.mine, { params: { page, size: DEFAULT_PAGE_SIZE } }); }
  findMine(id: string) { return this.http.get<AdmissionDetail>(`${this.mine}/${id}`); }
  create(establishmentId: string, details: AdmissionDetails) { return this.http.post<AdmissionDetail>(this.mine, { establishmentId, details }); }
  update(id: string, details: AdmissionDetails) { return this.http.put<AdmissionDetail>(`${this.mine}/${id}`, details); }
  upload(id: string, documentTypeId: string, file: File) {
    const form = new FormData();
    form.append('documentTypeId', documentTypeId);
    form.append('file', file);
    return this.http.post<AdmissionDocument>(`${this.mine}/${id}/documents`, form);
  }
  removeDocument(id: string, documentId: string) { return this.http.delete<void>(`${this.mine}/${id}/documents/${documentId}`); }
  downloadMine(id: string, documentId: string) { return this.http.get(`${this.mine}/${id}/documents/${documentId}`, { responseType: 'blob' }); }
  submit(id: string) { return this.http.post<AdmissionDetail>(`${this.mine}/${id}/submit`, null); }
  withdraw(id: string) { return this.http.post<void>(`${this.mine}/${id}/withdraw`, null); }
  acceptInvitation(id: string) { return this.http.post<AdmissionDetail>(`${this.mine}/${id}/invitation/accept`, null); }

  file(school: string) { return this.http.get<AdmissionFile>(`${this.api}/establishments/${school}/admission-settings`); }
  saveFile(school: string, file: AdmissionFile) { return this.http.put<AdmissionFile>(`${this.api}/establishments/${school}/admission-settings`, file); }
  list(school: string, status: AdmissionStatus | '', search: string, page = 0, context = new HttpContext()) {
    return this.http.get<Page<Admission>>(this.received(school), { context, params: { ...(status ? { status } : {}), ...(search ? { search } : {}), page, size: DEFAULT_PAGE_SIZE } });
  }
  find(school: string, id: string) { return this.http.get<AdmissionDetail>(`${this.received(school)}/${id}`); }
  download(school: string, id: string, documentId: string) { return this.http.get(`${this.received(school)}/${id}/documents/${documentId}`, { responseType: 'blob' }); }
  requestChanges(school: string, id: string, message: string) { return this.http.post<AdmissionDetail>(`${this.received(school)}/${id}/request-changes`, { message }); }
  reject(school: string, id: string, message: string) { return this.http.post<AdmissionDetail>(`${this.received(school)}/${id}/reject`, { message }); }
  accept(school: string, id: string, paymentRequired: boolean) { return this.http.post<AdmissionDetail>(`${this.received(school)}/${id}/accept`, { paymentRequired }); }
  sendInvitation(school: string, id: string, paymentRequired = true) { return this.http.post<void>(`${this.received(school)}/${id}/invitation`, null, { params: { paymentRequired } }); }

  pending(school: string, studentId: string) { return this.http.get<PendingAdmission>(`${this.api}/establishments/${school}/students/${studentId}/pending-admission`); }

  private received(school: string): string { return `${this.api}/establishments/${school}/admissions`; }
}
