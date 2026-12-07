import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FileDownloadService } from './file-download.service';

describe('FileDownloadService', () => {
  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });
  afterEach(() => jasmine.clock().uninstall());

  it('déclenche le téléchargement puis libère le lien temporaire', () => {
    const anchor = document.createElement('a');
    const click = spyOn(anchor, 'click').and.callFake(() => expect(anchor.isConnected).toBeTrue());
    spyOn(document, 'createElement').and.returnValue(anchor);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:receipt');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const pdf = new Blob(['%PDF'], { type: 'application/pdf' });
    TestBed.inject(FileDownloadService).save(pdf, 'recu-001.pdf');
    expect(click).toHaveBeenCalledTimes(1);
    expect(anchor.download).toBe('recu-001.pdf');
    expect(anchor.href).toBe('blob:receipt');
    expect(anchor.isConnected).toBeFalse();
    expect(URL.createObjectURL).toHaveBeenCalledWith(pdf);
    jasmine.clock().tick(1);
    expect(revoke).toHaveBeenCalledOnceWith('blob:receipt');
  });

  it('nettoie le lien même si le navigateur refuse le téléchargement', () => {
    const anchor = document.createElement('a');
    spyOn(anchor, 'click').and.throwError('Download refused');
    spyOn(document, 'createElement').and.returnValue(anchor);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:receipt');
    const revoke = spyOn(URL, 'revokeObjectURL');
    expect(() => TestBed.inject(FileDownloadService).save(new Blob(), 'receipt.pdf')).toThrowError('Download refused');
    expect(anchor.isConnected).toBeFalse();
    jasmine.clock().tick(1);
    expect(revoke).toHaveBeenCalledOnceWith('blob:receipt');
  });
});
