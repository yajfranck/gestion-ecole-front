import { Component, computed, effect, inject, input, OnInit, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable } from 'rxjs';
import { FileDownloadService } from '../../service/file-download-service/file-download.service';
import { DialogComponent } from '../dialog/dialog.component';

export interface ViewableDocument { id: string; label: string; fileName: string; mediaType: string }

const IMAGES = ['image/png', 'image/jpeg', 'image/webp'];

/** Affiche des PDF et des images sans quitter la page. Tout autre type est seulement proposé au téléchargement. */
@Component({
  selector: 'app-document-viewer',
  imports: [DialogComponent],
  templateUrl: './document-viewer.component.html',
  styleUrl: './document-viewer.component.css'
})
export class DocumentViewerComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly files = inject(FileDownloadService);
  readonly documents = input.required<readonly ViewableDocument[]>();
  readonly startId = input.required<string>();
  readonly load = input.required<(id: string) => Observable<Blob>>();
  readonly dismiss = output<void>();
  protected readonly index = signal(0);
  protected readonly current = computed(() => this.documents()[this.index()]);
  protected readonly blob = signal<Blob | null>(null);
  protected readonly url = signal<string | null>(null);
  protected readonly failed = signal(false);
  protected readonly enlarged = signal(false);
  protected readonly attempt = signal(0);
  protected readonly kind = computed(() => {
    const type = this.current()?.mediaType;
    if (IMAGES.includes(type)) return 'image';
    // Certains navigateurs mobiles n'ont pas de lecteur PDF intégré.
    return type === 'application/pdf' && navigator.pdfViewerEnabled !== false ? 'pdf' : 'other';
  });
  /** Page ajustée en largeur, sans volet de miniatures. L'adresse vient d'un Blob créé ici, dont le type est imposé : jamais une adresse reçue du serveur. */
  protected readonly frame = computed<SafeResourceUrl | null>(() => {
    const url = this.url();
    return url && this.kind() === 'pdf' ? this.sanitizer.bypassSecurityTrustResourceUrl(`${url}#navpanes=0&view=FitH`) : null;
  });

  constructor() {
    effect(onCleanup => {
      const document = this.current();
      this.attempt();
      let url: string | null = null;
      this.blob.set(null); this.url.set(null); this.failed.set(false); this.enlarged.set(false);
      if (!document) return;
      const call = this.load()(document.id).subscribe({
        next: blob => {
          const typed = new Blob([blob], { type: document.mediaType });
          this.blob.set(typed);
          if (this.kind() !== 'other') { url = URL.createObjectURL(typed); this.url.set(url); }
        },
        error: () => this.failed.set(true)
      });
      onCleanup(() => { call.unsubscribe(); if (url) URL.revokeObjectURL(url); });
    });
  }

  ngOnInit(): void { this.index.set(Math.max(0, this.documents().findIndex(item => item.id === this.startId()))); }

  protected move(step: number): void { this.index.update(value => Math.min(this.documents().length - 1, Math.max(0, value + step))); }

  protected download(): void {
    const blob = this.blob();
    if (blob) this.files.save(blob, this.current().fileName);
  }
}
