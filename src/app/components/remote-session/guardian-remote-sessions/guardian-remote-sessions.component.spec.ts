import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { asyncScheduler, of, scheduled } from 'rxjs';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { localDateKey } from '../../../shared/date-range';
import { pageOf } from '../../../testing/page-fixture';
import { remoteSessionFixture } from '../../../testing/remote-session-fixture';
import { GuardianRemoteSessionsComponent } from './guardian-remote-sessions.component';

describe('GuardianRemoteSessionsComponent', () => {
  const api = jasmine.createSpyObj('RemoteSessionService', ['listForChild']);
  async function create(studentId: string) {
    api.listForChild.calls.reset();
    api.listForChild.and.returnValue(of(pageOf([remoteSessionFixture({ participationStatus: 'PRESENT' }), remoteSessionFixture({ id: 's2', phase: 'PAST', replayUrl: 'https://exemple.test/r' })])));
    TestBed.configureTestingModule({ imports: [GuardianRemoteSessionsComponent], providers: [provideZonelessChangeDetection(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ studentId, academicYearId: 'year' })) } },
      { provide: RemoteSessionService, useValue: api }, { provide: GuardianService, useValue: { getMyChildren: () => scheduled([[{ id: 'ada', establishmentId: 'school', firstName: 'Ada', lastName: 'Exemple' }]], asyncScheduler) } }] });
    const fixture = TestBed.createComponent(GuardianRemoteSessionsComponent);
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    await fixture.whenStable();
    return Object.assign(fixture.nativeElement as HTMLElement, { settle: () => fixture.whenStable() });
  }

  it('utilise l’établissement du lien tuteur et affiche liens et participation', async () => {
    const root = await create('ada');
    expect(api.listForChild).toHaveBeenCalledOnceWith({ establishmentId: 'school', academicYearId: 'year' }, 'ada', { from: localDateKey() }, 0);
    expect([...root.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')].map(item => [item.textContent?.trim(), item.rel])).toEqual([['Rejoindre', 'noopener noreferrer'], ['Revoir', 'noopener noreferrer']]);
    expect(root.textContent).toContain('Présent');
  });

  it('lit les séances passées jusqu’à hier', async () => {
    const root = await create('ada');
    root.querySelectorAll<HTMLButtonElement>('.tab')[1].click();
    await root.settle();
    const period = api.listForChild.calls.mostRecent().args[2];
    expect(Object.keys(period)).toEqual(['to']);
    expect(period.to < localDateKey()).toBeTrue();
    expect(root.querySelectorAll('.tab')[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('refuse un enfant non lié sans lire de séance', async () => {
    const root = await create('autre');
    expect(root.textContent).toContain('pas accessible');
    expect(api.listForChild).not.toHaveBeenCalled();
  });
});
