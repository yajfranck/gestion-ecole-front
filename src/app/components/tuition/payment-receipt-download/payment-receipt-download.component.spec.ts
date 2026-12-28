import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { PaymentReceiptDownloadComponent } from './payment-receipt-download.component';

const PDF = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
import { ToastService } from '../../../service/toast-service/toast.service';

describe('PaymentReceiptDownloadComponent', () => {
  let api: jasmine.SpyObj<TuitionService>;
  let files: jasmine.SpyObj<FileDownloadService>;
  let allowed: boolean;
  beforeEach(() => {
    allowed = true;
    api = jasmine.createSpyObj<TuitionService>('TuitionService', ['downloadReceipt']);
    api.downloadReceipt.and.returnValue(of(PDF));
    files = jasmine.createSpyObj<FileDownloadService>('FileDownloadService', ['save']);
    TestBed.configureTestingModule({
      imports: [PaymentReceiptDownloadComponent],
      providers: [provideZonelessChangeDetection(), { provide: TuitionService, useValue: api },
        { provide: FileDownloadService, useValue: files },
        { provide: WorkspaceAccessService, useValue: { hasPermission: () => allowed } }],
    });
  });
  async function create() {
    const fixture = TestBed.createComponent(PaymentReceiptDownloadComponent);
    for (const [key, value] of Object.entries({ establishmentId: 'school', academicYearId: 'year', paymentId: 'payment', receiptNumber: 'REC/001' })) fixture.componentRef.setInput(key, value);
    fixture.detectChanges(); await fixture.whenStable();
    return fixture;
  }
  it('télécharge le PDF du paiement avec un nom de fichier nettoyé', async () => {
    const fixture = await create();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(api.downloadReceipt).toHaveBeenCalledOnceWith('school', 'year', 'payment');
    expect(files.save).toHaveBeenCalledOnceWith(PDF, 'recu-REC_001.pdf');
    expect(fixture.componentInstance['loading']()).toBeFalse();
  });
  it('place la commande dans le menu d’actions d’un tableau', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('menu', true); await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.btn')).toBeNull();
    root.querySelector<HTMLButtonElement>('[role="menu"] button')!.click();
    expect(files.save).toHaveBeenCalledTimes(1);
  });
  it('masque la commande et interdit l’appel sans permission', async () => {
    allowed = false;
    const fixture = await create();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    fixture.componentInstance['download']();
    expect(api.downloadReceipt).not.toHaveBeenCalled();
  });
  it('conserve le bouton après une erreur et permet de réessayer', async () => {
    api.downloadReceipt.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const fixture = await create();
    fixture.componentInstance['download']();
    fixture.detectChanges();
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('Impossible de télécharger');
    expect(fixture.componentInstance['loading']()).toBeFalse();
    api.downloadReceipt.and.returnValue(of(PDF));
    fixture.componentInstance['download']();
    expect(files.save).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(ToastService).notifications()).toHaveSize(1);
  });
  it('bloque les doubles clics et ignore une réponse d’une autre année', async () => {
    const response = new Subject<Blob>();
    api.downloadReceipt.and.returnValue(response);
    const fixture = await create();
    fixture.componentInstance['download']();
    fixture.componentInstance['download']();
    expect(api.downloadReceipt).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('academicYearId', 'new-year');
    response.next(PDF); response.complete();
    expect(files.save).not.toHaveBeenCalled();
    expect(fixture.componentInstance['loading']()).toBeFalse();
  });
  it('annule une requête après fermeture de la vue', async () => {
    const response = new Subject<Blob>();
    api.downloadReceipt.and.returnValue(response);
    const fixture = await create();
    fixture.componentInstance['download']();
    fixture.destroy(); response.next(PDF);
    expect(files.save).not.toHaveBeenCalled();
    expect(response.observed).toBeFalse();
  });
});
