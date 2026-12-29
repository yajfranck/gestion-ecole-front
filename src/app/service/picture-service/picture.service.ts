import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Logo de l'établissement ou photo d'un élève, désignés par leur chemin sous l'API. */
@Injectable({ providedIn: 'root' })
export class PictureService {
  private readonly http = inject(HttpClient);

  static logoPath(establishmentId: string): string { return `/establishments/${establishmentId}/logo`; }
  static studentPhotoPath(establishmentId: string, studentId: string): string { return `/establishments/${establishmentId}/students/${studentId}/photo`; }

  /** `null` quand aucune image n'est enregistrée. */
  getPicture(path: string): Observable<Blob | null> {
    return this.http.get(environment.apiUrl + path, { responseType: 'blob' }).pipe(
      catchError((error: unknown) => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error)));
  }

  savePicture(path: string, picture: Blob): Observable<void> {
    const body = new FormData();
    body.append('file', picture, picture.type === 'image/png' ? 'image.png' : 'image.jpg');
    return this.http.put<void>(environment.apiUrl + path, body);
  }

  deletePicture(path: string): Observable<void> { return this.http.delete<void>(environment.apiUrl + path); }

  /** Réduit l'image avant l'envoi et applique son orientation : une photo de téléphone est lourde et souvent tournée. */
  async shrink(file: File, maxSide = 600): Promise<Blob> {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image illisible')), type, 0.9));
  }
}
