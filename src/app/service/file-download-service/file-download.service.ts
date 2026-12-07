import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FileDownloadService {
  private readonly document = inject(DOCUMENT);

  save(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    try {
      anchor.href = url;
      anchor.download = fileName;
      anchor.hidden = true;
      this.document.body.appendChild(anchor);
      anchor.click();
    } finally {
      anchor.remove();
      // Give the browser time to start consuming the object URL.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }
}
