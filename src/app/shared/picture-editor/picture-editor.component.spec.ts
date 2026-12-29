import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PictureService } from '../../service/picture-service/picture.service';
import { PictureEditorComponent } from './picture-editor.component';

describe('PictureEditorComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/logo`;

  function create(editable: boolean) {
    TestBed.configureTestingModule({ imports: [PictureEditorComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(PictureEditorComponent);
    fixture.componentRef.setInput('path', PictureService.logoPath('s'));
    fixture.componentRef.setInput('label', 'Logo');
    fixture.componentRef.setInput('description', 'Logo');
    fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), root: fixture.nativeElement as HTMLElement };
  }

  it('distingue l’absence de logo d’une erreur', async () => {
    const { fixture, http, root } = create(false);
    http.expectOne(url).flush(new Blob(), { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(root.textContent).toContain('Aucun logo');
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('input')).toBeNull();
  });

  it('envoie une image puis relit celle enregistrée', async () => {
    const { fixture, http, root } = create(true);
    http.expectOne(url).flush(new Blob(), { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    spyOn(TestBed.inject(PictureService), 'shrink').and.resolveTo(new Blob(['x'], { type: 'image/png' }));
    const files = new DataTransfer();
    files.items.add(new File(['x'], 'logo.png', { type: 'image/png' }));
    const field = root.querySelector('input')!;
    field.files = files.files;
    field.dispatchEvent(new Event('change'));
    await new Promise(resolve => setTimeout(resolve));
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush(null);
    http.expectOne({ method: 'GET', url }).flush(new Blob(['x'], { type: 'image/png' }));
    await fixture.whenStable();
    expect(root.querySelector('img')).not.toBeNull();
  });
});
