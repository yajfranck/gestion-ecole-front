import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { announcementFixture } from '../../../testing/communication-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AnnouncementListComponent } from './announcement-list.component';

describe('AnnouncementListComponent', () => {
  const api = jasmine.createSpyObj('AnnouncementService', ['list', 'transition']);
  const summary = { refresh: jasmine.createSpy('refresh') };
  const confirmation = { confirm: jasmine.createSpy('confirm') };
  const all = ['read', 'create', 'update', 'publish', 'archive'].map(action => `can_announcement_${action}`);
  const params = new BehaviorSubject(convertToParamMap({ establishmentId: 'school' }));

  async function create(permissions = all) {
    for (const spy of [api.list, api.transition, summary.refresh, confirmation.confirm]) spy.calls.reset();
    params.next(convertToParamMap({ establishmentId: 'school' }));
    api.list.and.returnValue(of(pageOf([announcementFixture(), announcementFixture({ id: 'a2', title: 'Congés', status: 'PUBLISHED', publishedAt: '2026-12-02T08:00:00Z', readCount: 3, recipientCount: 12 })])));
    api.transition.and.returnValue(of(announcementFixture({ status: 'PUBLISHED' })));
    TestBed.configureTestingModule({ imports: [AnnouncementListComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions),
      { provide: ActivatedRoute, useValue: { paramMap: params } }, { provide: AnnouncementService, useValue: api },
      { provide: CommunicationSummaryService, useValue: summary }, { provide: ConfirmationDialogService, useValue: confirmation }] });
    const fixture = TestBed.createComponent(AnnouncementListComponent);
    await fixture.whenStable();
    return fixture;
  }

  it('affiche états, destinataires et lectures', async () => {
    const text = (await create()).nativeElement.textContent;
    expect(text).toContain('Brouillon');
    expect(text).toContain('Toute l’école');
    expect(text).toContain('3 / 12');
  });

  it('ne publie qu’après confirmation puis actualise les compteurs', async () => {
    const fixture = await create();
    fixture.componentInstance['publish'](announcementFixture());
    expect(api.transition).not.toHaveBeenCalled();
    expect(confirmation.confirm.calls.mostRecent().args[0]).toContain('Toute l’école');
    confirmation.confirm.calls.mostRecent().args[1]();
    expect(api.transition).toHaveBeenCalledOnceWith('school', 'a1', 'publish');
    expect(summary.refresh).toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('filtre par état et recharge au changement d’école', async () => {
    const fixture = await create();
    fixture.componentInstance['filter']('DRAFT');
    expect(api.list).toHaveBeenCalledWith('school', 'DRAFT', 0);
    params.next(convertToParamMap({ establishmentId: 'school-1' }));
    await fixture.whenStable();
    expect(api.list).toHaveBeenCalledWith('school-1', 'DRAFT', 0);
  });

  it('masque les actions sans permission et n’appelle rien sans lecture', async () => {
    const fixture = await create(['can_announcement_read']);
    expect(fixture.nativeElement.textContent).not.toContain('Nouvelle annonce');
    expect(fixture.nativeElement.textContent).not.toContain('Publier');
    TestBed.resetTestingModule();
    await create([]);
    expect(api.list).not.toHaveBeenCalled();
  });

  it('affiche l’état vide et l’erreur', async () => {
    const fixture = await create();
    api.list.and.returnValue(of(pageOf([])));
    fixture.componentInstance['load'](); await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Aucune annonce pour le moment');
    api.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.componentInstance['load'](); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Réessayer');
  });
});
