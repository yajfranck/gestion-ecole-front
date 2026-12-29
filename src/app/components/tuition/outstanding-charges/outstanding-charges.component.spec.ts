import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import type { OutstandingChargesPage, StudentFeeCharge } from '../../../models/tuition/tuition.model';
import { pageOf } from '../../../testing/page-fixture';
import { OutstandingChargesComponent } from './outstanding-charges.component';

const CASHIER = ['can_tuition_read', 'can_tuition_outstanding_read', 'can_payment_record', 'can_tuition_fee_type_read', 'can_student_read'];
const TYPES = [
  { id: 'type-1', establishmentId: 'school', code: 'SCOLARITE', name: 'Scolarité', enabled: true, createdAt: '', updatedAt: '' },
  { id: 'type-2', establishmentId: 'school', code: 'CANTINE', name: 'Cantine', enabled: true, createdAt: '', updatedAt: '' }
];

describe('OutstandingChargesComponent', () => {
  const charge: StudentFeeCharge = {
    id: 'charge-1', feeId: 'fee-1', establishmentId: 'school', academicYearId: 'year', studentId: 'student-1',
    studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace', name: 'Scolarité T1',
    amount: 100, currency: 'XAF', dueDate: '2027-01-15', totalPaid: 30, balance: 70, overdue: false, payments: []
  };

  const secondCharge: StudentFeeCharge = { ...charge, id: 'charge-2', feeId: 'fee-2', name: 'Cantine T1', amount: 40, dueDate: '2027-02-10', totalPaid: 0, balance: 40 };

  function mount(permissions = CASHIER) {
    TestBed.configureTestingModule({
      imports: [OutstandingChargesComponent],
      providers: [providePermissionFixture(permissions, ['school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    const fixture = TestBed.createComponent(OutstandingChargesComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'year');
    fixture.componentRef.setInput('feeTypes', TYPES);
    fixture.detectChanges();
    return { fixture, http };
  }

  const outstanding = (charges: StudentFeeCharge[], overrides: Partial<OutstandingChargesPage> = {}): OutstandingChargesPage =>
    ({ ...pageOf(charges), totals: charges.length ? [{ currency: 'XAF', balance: 91000, overdueBalance: 21000 }] : [], ...overrides });
  const outstandingRequest = (http: HttpTestingController, year = 'year') =>
    http.expectOne((request) => request.url.endsWith(`/school-years/${year}/tuition-fees/outstanding`));

  function settle(http: HttpTestingController, charges: StudentFeeCharge[] = [charge], overrides: Partial<OutstandingChargesPage> = {}) {
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([{ code: 'CASH', name: 'Espèces', enabled: true }]);
    outstandingRequest(http).flush(outstanding(charges, overrides));
  }

  it('charge les créances de l’année et les moyens de paiement du périmètre', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('Scolarité T1');
    http.verify();
  });

  const formUrl = (request: { url: string }) => request.url.endsWith('/school-years/year/fee-collections/form');
  const openRow = (fixture: ReturnType<typeof mount>['fixture']) => {
    const root = fixture.nativeElement as HTMLElement;
    [...root.querySelectorAll<HTMLButtonElement>('tbody button')].find(button => button.textContent?.trim() === 'Encaisser')!.click();
    fixture.detectChanges();
    return root;
  };

  it('ouvre l’encaissement de l’élève de la ligne en demandant d’abord le type de frais', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();
    const root = openRow(fixture);

    const dialog = root.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Encaisser · Ada Lovelace');
    expect(dialog.textContent).toContain('STU-1');
    const select = dialog.querySelector<HTMLSelectElement>('select[name="collectionFeeType"]')!;
    expect([...select.options].map(option => option.textContent?.trim())).toEqual(['Choisir un type de frais', 'Scolarité', 'Cantine']);
    expect(select.value).toBe('');
    // Aucun formulaire ni appel tant que le type n'est pas choisi.
    http.expectNone(formUrl);
    expect(dialog.querySelector('input[name="collectionAmount"]')).toBeNull();
    expect(dialog.textContent).not.toContain('Changer d’élève');
    http.verify();
  });

  it('interroge le formulaire pour l’élève et le type choisis', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();
    const root = openRow(fixture);
    const select = root.querySelector<HTMLSelectElement>('dialog select[name="collectionFeeType"]')!;
    select.value = 'type-2'; select.dispatchEvent(new Event('change'));
    const request = http.expectOne(formUrl);
    expect(request.request.params.get('feeTypeId')).toBe('type-2');
    expect(request.request.params.get('studentId')).toBe('student-1');
    request.flush({ feeTypeId: 'type-2', feeTypeCode: 'CANTINE', feeTypeName: 'Cantine', nextStep: 'COLLECT', studentCreationAllowed: false, descriptionRequired: false, customFeeAllowed: false,
      studentId: 'student-1', enrollmentId: 'e-1', schoolClassId: 'c-1', options: [] });
    fixture.detectChanges();
    expect(root.querySelector('dialog')!.textContent).toContain('Aucun frais « Cantine » n’est prévu pour Ada Lovelace');
    http.verify();
  });

  it('laisse ouvrir l’encaissement même si la créance de la ligne est bloquée, l’éligibilité dépendant du type choisi', () => {
    const { fixture, http } = mount();
    settle(http, [{ ...charge, paymentEligibility: { enabled: true, mode: 'FULL_PAYMENT', priority: 2, blocked: true, blockingFees: [] } }]);
    fixture.detectChanges();
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody button')].find(item => item.textContent?.trim() === 'Encaisser')!;
    expect(button.disabled).toBeFalse();
    http.verify();
  });

  it('relit les créances à la fermeture après un encaissement, et pas avant', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();
    openRow(fixture);
    const emitted = jasmine.createSpy('collected');
    fixture.componentInstance.collected.subscribe(emitted);
    fixture.componentInstance['onCollected']();
    http.expectNone(request => request.url.endsWith('/tuition-fees/outstanding'));
    fixture.componentInstance['closePayment']();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('dialog')).toBeNull();
    outstandingRequest(http).flush(outstanding([charge]));
    expect(emitted).toHaveBeenCalledTimes(1);
    http.verify();
  });

  it('ne relit rien à la fermeture sans encaissement', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();
    openRow(fixture);
    fixture.componentInstance['closePayment']();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-fee-collection')).toBeNull();
    http.expectNone(request => request.url.endsWith('/tuition-fees/outstanding'));
    http.verify();
  });

  it('masque Encaisser sans les droits d’encaissement complets', () => {
    const { fixture, http } = mount(['can_tuition_read', 'can_tuition_outstanding_read', 'can_payment_record']);
    settle(http);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('tbody')!.textContent).not.toContain('Encaisser');
    http.verify();
  });

  describe('liste paginée par le serveur', () => {
    const plain = (fixture: ReturnType<typeof mount>['fixture']) => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

    it('conserve l’ordre du serveur et affiche les totaux de tout le résultat, pas de la page', () => {
      const { fixture, http } = mount();
      settle(http, [secondCharge, { ...charge, overdue: true }], { totalElements: 45, totalPages: 3, last: false });
      fixture.detectChanges();
      const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map(row => row.textContent!);
      expect(rows.length).toBe(2);
      expect(rows[0]).toContain('Cantine T1');
      expect(rows[1]).toContain('En retard');
      expect(plain(fixture)).toContain('45 créances à régler');
      expect(plain(fixture)).toContain('Reste à payer : 91 000 FCFA');
      expect(plain(fixture)).toContain('Dont en retard : 21 000 FCFA');
      expect(plain(fixture)).toContain('Page 1 sur 3');
      http.verify();
    });

    it('distingue les deux francs CFA lorsque les totaux portent sur plusieurs devises', () => {
      const { fixture, http } = mount();
      settle(http, [charge], { totals: [{ currency: 'XAF', balance: 1, overdueBalance: 0 }, { currency: 'XOF', balance: 2, overdueBalance: 0 }] });
      fixture.detectChanges();
      expect(plain(fixture)).toContain('Afrique centrale) : 1 FCFA');
      expect(plain(fixture)).toContain('Afrique de l’Ouest) : 2 FCFA');
      http.verify();
    });

    it('demande la page suivante au serveur', () => {
      const { fixture, http } = mount();
      settle(http, [charge], { totalElements: 21, totalPages: 2, last: false });
      fixture.detectChanges();
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(button => button.textContent?.trim() === 'Suivant')!.click();
      const request = outstandingRequest(http);
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('size')).toBe('10');
      request.flush(outstanding([secondCharge], { page: 1, first: false, totalElements: 21, totalPages: 2 }));
      fixture.detectChanges();
      expect(plain(fixture)).toContain('Page 2 sur 2');
      http.verify();
    });

    it('revient à la dernière page existante quand un encaissement vide la page affichée', () => {
      const { fixture, http } = mount();
      settle(http, [charge], { totalElements: 21, totalPages: 2, last: false });
      fixture.componentInstance['load'](1);
      outstandingRequest(http).flush(outstanding([secondCharge], { page: 1, first: false, totalElements: 21, totalPages: 2 }));
      fixture.componentInstance['onCollected']();
      fixture.componentInstance['closePayment']();
      const same = outstandingRequest(http);
      expect(same.request.params.get('page')).toBe('1');
      same.flush(outstanding([], { page: 1, first: false, totalElements: 20, totalPages: 1 }));
      const previous = outstandingRequest(http);
      expect(previous.request.params.get('page')).toBe('0');
      previous.flush(outstanding([charge], { totalElements: 20 }));
      fixture.detectChanges();
      expect(plain(fixture)).toContain('Ada Lovelace');
      http.verify();
    });

    it('propose de réessayer la même page après une erreur', () => {
      const { fixture, http } = mount();
      settle(http);
      fixture.componentInstance['load'](2);
      outstandingRequest(http).flush(null, { status: 500, statusText: 'Erreur' });
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!.textContent).toContain('Impossible de charger les soldes impayés.');
      fixture.componentInstance.reload();
      expect(outstandingRequest(http).request.params.get('page')).toBe('2');
    });
  });

  describe('filtres', () => {
    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    const type = (fixture: ReturnType<typeof mount>['fixture'], value: string) => {
      const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#outstanding-search')!;
      input.value = value; input.dispatchEvent(new Event('input'));
    };

    it('attend la fin de la saisie avant une seule recherche serveur', async () => {
      const { fixture, http } = mount();
      settle(http);
      // ngModel raccorde le champ après une micro-tâche.
      await Promise.resolve();
      type(fixture, 'lov'); jasmine.clock().tick(200);
      type(fixture, ' lovelace '); jasmine.clock().tick(200);
      http.expectNone(request => request.url.endsWith('/outstanding'));
      jasmine.clock().tick(200);
      const request = outstandingRequest(http);
      expect(request.request.params.get('search')).toBe('lovelace');
      expect(request.request.params.get('page')).toBe('0');
      request.flush(outstanding([]));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Aucune créance ne correspond à ces filtres.');
      http.verify();
    });

    it('propose les échéances et les types de frais', () => {
      const { fixture, http } = mount();
      settle(http);
      const options = (id: string) => [...(fixture.nativeElement as HTMLElement).querySelectorAll(`#${id} option`)].map(option => option.textContent!.trim());
      expect(options('outstanding-due')).toEqual(['Toutes', 'En retard', 'Non échues']);
      expect(options('outstanding-fee-type')).toEqual(['Tous les types', 'Scolarité', 'Cantine']);
    });

    it('cumule échéance, type de frais et classe, applique la saisie en attente, puis efface tout', async () => {
      const { fixture, http } = mount();
      settle(http);
      // ngModel raccorde le champ après une micro-tâche.
      await Promise.resolve();
      type(fixture, 'ada');
      fixture.componentInstance['onDueStatus']('NOT_OVERDUE');
      const first = outstandingRequest(http);
      expect(first.request.params.get('dueStatus')).toBe('NOT_OVERDUE');
      expect(first.request.params.get('search')).toBe('ada');
      fixture.componentInstance['onClassFilter']('class-1');
      // La réponse du filtre précédent ne doit plus être attendue.
      expect(first.cancelled).toBeTrue();
      const second = outstandingRequest(http);
      expect(second.request.params.get('schoolClassId')).toBe('class-1');
      second.flush(outstanding([charge], { totalPages: 3, last: false }));
      fixture.componentInstance['load'](2);
      outstandingRequest(http).flush(outstanding([charge], { page: 2, totalPages: 3 }));
      fixture.componentInstance['onFeeType']('type-2');
      // Un nouveau filtre repart de la première page et garde les précédents.
      const third = outstandingRequest(http);
      expect(third.request.params.get('page')).toBe('0');
      expect(third.request.params.get('feeTypeId')).toBe('type-2');
      expect(third.request.params.get('dueStatus')).toBe('NOT_OVERDUE');
      expect(third.request.params.get('schoolClassId')).toBe('class-1');
      third.flush(outstanding([charge]));
      fixture.componentInstance['clearFilters']();
      const cleared = outstandingRequest(http).request.params;
      expect(cleared.keys().sort()).toEqual(['page', 'size']);
      jasmine.clock().tick(1000);
      http.verify();
    });

    it('réinitialise les filtres et ignore la recherche en attente au changement d’année', async () => {
      const { fixture, http } = mount();
      settle(http);
      // ngModel raccorde le champ après une micro-tâche.
      await Promise.resolve();
      type(fixture, 'ada');
      fixture.componentRef.setInput('academicYearId', 'year-2');
      fixture.detectChanges();
      jasmine.clock().tick(1000);
      expect(fixture.componentInstance['searchDraft']()).toBe('');
      expect(fixture.nativeElement.textContent).not.toContain('Ada Lovelace');
      http.expectOne(r => r.url.endsWith('/establishments/school/payment-methods')).flush([]);
      const request = outstandingRequest(http, 'year-2');
      expect(request.request.params.has('search')).toBeFalse();
      request.flush(outstanding([]));
      http.verify();
    });
  });

  it('n’interroge pas les créances sans la permission de lecture', () => {
    const { fixture, http } = mount(['can_tuition_read']);
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([]);
    http.expectNone((request) => request.url.endsWith('/tuition-fees/outstanding'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('n’est pas autorisée pour votre compte');
    http.verify();
  });
});
