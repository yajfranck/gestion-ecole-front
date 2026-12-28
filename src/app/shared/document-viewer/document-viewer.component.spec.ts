import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { FileDownloadService } from '../../service/file-download-service/file-download.service';
import { DocumentViewerComponent, ViewableDocument } from './document-viewer.component';

describe('DocumentViewerComponent', () => {
  const documents: ViewableDocument[] = [
    { id: 'd1', label: 'Acte', fileName: 'acte.pdf', mediaType: 'application/pdf' },
    { id: 'd2', label: 'Photo', fileName: 'photo.png', mediaType: 'image/png' },
    { id: 'd3', label: 'Page', fileName: 'page.html', mediaType: 'text/html' }];
  const save = jasmine.createSpy('save');
  async function create(startId: string, load: (id: string) => Observable<Blob> = () => of(new Blob(['x'], { type: 'text/html' }))) {
    TestBed.configureTestingModule({ imports: [DocumentViewerComponent], providers: [provideZonelessChangeDetection(), { provide: FileDownloadService, useValue: { save } }] });
    const fixture = TestBed.createComponent(DocumentViewerComponent);
    fixture.componentRef.setInput('documents', documents); fixture.componentRef.setInput('startId', startId); fixture.componentRef.setInput('load', load);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, button: (text: string) => [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text)! };
  }

  it('ouvre le document choisi, passe au suivant et libère les fichiers', async () => {
    const created = spyOn(URL, 'createObjectURL').and.returnValue('blob:essai'); const revoked = spyOn(URL, 'revokeObjectURL');
    const { fixture, root, button } = await create('d2');
    expect(root.querySelector('h2')?.textContent).toContain('Photo');
    expect(root.querySelector('img')?.getAttribute('src')).toBe('blob:essai');
    // Le type annoncé par la réponse ne compte pas : celui contrôlé à l'envoi est imposé.
    expect((created.calls.first().args[0] as Blob).type).toBe('image/png');
    button('Télécharger').click(); expect(save).toHaveBeenCalledWith(jasmine.any(Blob), 'photo.png');
    button('Suivant').click(); await fixture.whenStable();
    expect(revoked).toHaveBeenCalledWith('blob:essai');
    expect(root.querySelector('img, iframe')).toBeNull();
    expect(root.textContent).toContain('Téléchargez-le');
    expect(created).toHaveBeenCalledTimes(1);
    expect(button('Suivant').disabled).toBeTrue();
  });

  it('permet de réessayer après une erreur', async () => {
    let calls = 0;
    const { fixture, root, button } = await create('d3', () => ++calls === 1 ? throwError(() => new Error('panne')) : of(new Blob(['x'])));
    expect(root.querySelector('[role=alert]')).not.toBeNull();
    expect(button('Télécharger').disabled).toBeTrue();
    button('Réessayer').click(); await fixture.whenStable();
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(calls).toBe(2);
  });
});
