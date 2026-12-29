import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DocumentVerification } from '../../models/document-verification/document-verification.model';

@Injectable({ providedIn: 'root' })
export class DocumentVerificationService {
  private readonly http = inject(HttpClient);

  verify(code: string): Observable<DocumentVerification> {
    return this.http.get<DocumentVerification>(`${environment.apiUrl}/document-verifications/${encodeURIComponent(code)}`);
  }
}
