import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import type { StudentFeeCharge } from '../../../models/tuition/tuition.model';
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

  function settle(http: HttpTestingController, charges: StudentFeeCharge[] = [charge]) {
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([{ code: 'CASH', name: 'Espèces', enabled: true }]);
    http.expectOne((request) => request.url.endsWith('/school-years/year/tuition-fees/outstanding')).flush(charges);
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
    settle(http);
    expect(emitted).toHaveBeenCalledTimes(1);
    http.verify();
  });

  it('ne relit rien à la fermeture sans encaissement', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();
    openRow(fixture);
    fixture.componentInstance['closePayment']();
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

  describe('liste par élève', () => {
    it('affiche une ligne par élève avec tous ses frais à régler et le solde total', () => {
      const { fixture, http } = mount();
      settle(http, [charge, secondCharge]);
      fixture.detectChanges();
      const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
      expect(rows.length).toBe(1);
      expect(rows[0].querySelector('th')!.textContent).toContain('Ada Lovelace');
      expect([...rows[0].querySelectorAll('li')].map(item => item.textContent)).toEqual([jasmine.stringContaining('Scolarité T1'), jasmine.stringContaining('Cantine T1')]);
      expect(fixture.componentInstance['studentRows']()[0].totals).toEqual([{ currency: 'XAF', amount: 110 }]);
      expect(fixture.componentInstance['studentRows']()[0].nextDueDate).toBe('2027-01-15');
      http.verify();
    });

    it('place les élèves en retard en tête puis trie par nom', () => {
      const { fixture, http } = mount();
      settle(http, [
        charge,
        { ...charge, id: 'c-b', studentId: 'student-2', studentFirstName: 'Grace', studentLastName: 'Hopper' },
        { ...charge, id: 'c-c', studentId: 'student-3', studentFirstName: 'Alan', studentLastName: 'Turing', overdue: true }
      ]);
      fixture.detectChanges();
      const names = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody th')].map(cell => cell.firstChild!.textContent!.trim());
      expect(names).toEqual(['Alan Turing', 'Grace Hopper', 'Ada Lovelace']);
      expect((fixture.nativeElement as HTMLElement).querySelector('tbody')!.textContent).toContain('En retard');
      http.verify();
    });
  });

  describe('filtres', () => {
    const fee = (id: string, feeTypeId: string) => ({ id, feeTypeId } as unknown as import('../../../models/tuition/tuition.model').TuitionFee);
    const late = { ...secondCharge, id: 'charge-3', feeId: 'fee-2', studentId: 'student-2', studentNumber: 'STU-2', studentFirstName: 'Alan', studentLastName: 'Turing', overdue: true };
    function mountFiltered() {
      const ctx = mount();
      ctx.fixture.componentRef.setInput('fees', [fee('fee-1', 'type-1'), fee('fee-2', 'type-2')]);
      settle(ctx.http, [charge, secondCharge, late]);
      ctx.fixture.detectChanges();
      return ctx;
    }
    const students = (fixture: ReturnType<typeof mount>['fixture']) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody th')].map(cell => cell.firstChild!.textContent!.trim());
    const chargesOf = (fixture: ReturnType<typeof mount>['fixture']) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody li > span:first-child')].map(cell => cell.textContent!.trim());
    const choose = (fixture: ReturnType<typeof mount>['fixture'], id: string, value: string) => {
      const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(id)!;
      select.value = value; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    };

    it('propose les types présents parmi les créances et le nombre d’élèves en retard', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable(); fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect([...root.querySelectorAll<HTMLOptionElement>('#outstanding-fee-type option')].map(o => o.textContent?.trim())).toEqual(['Tous les types', 'Cantine', 'Scolarité']);
      expect([...root.querySelectorAll<HTMLOptionElement>('#outstanding-overdue option')].map(o => o.textContent?.trim())).toEqual(['Toutes les échéances', 'En retard (1 élève)', 'Non échues (1 élève)']);
      expect(root.textContent).toContain('2 élèves · 3 créances à régler');
      http.verify();
    });

    it('filtre par type de frais, à l’intérieur de chaque ligne', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      choose(fixture, '#outstanding-fee-type', 'type-2');
      expect(students(fixture)).toEqual(['Alan Turing', 'Ada Lovelace']);
      expect(chargesOf(fixture)).toEqual(['Cantine T1', 'Cantine T1']);
      expect(fixture.nativeElement.textContent).toContain('2 élèves sur 2 · 2 créances à régler');
      http.verify();
    });

    it('filtre les créances en retard ou non échues, cumulées avec le type', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      choose(fixture, '#outstanding-overdue', 'overdue');
      expect(students(fixture)).toEqual(['Alan Turing']);
      choose(fixture, '#outstanding-overdue', 'upcoming');
      expect(students(fixture)).toEqual(['Ada Lovelace']);
      expect(chargesOf(fixture)).toEqual(['Scolarité T1', 'Cantine T1']);
      choose(fixture, '#outstanding-fee-type', 'type-1');
      expect(chargesOf(fixture)).toEqual(['Scolarité T1']);
      http.verify();
    });

    const search = async (fixture: ReturnType<typeof mount>['fixture'], value: string) => {
      const root = fixture.nativeElement as HTMLElement;
      const input = root.querySelector<HTMLInputElement>('#outstanding-search')!;
      input.value = value; input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      return () => { root.querySelector<HTMLButtonElement>('form[aria-label="Filtrer les créances"] button[type="submit"]')!.click(); fixture.detectChanges(); };
    };

    it('recherche par nom au clic sur Rechercher, sans tenir compte des accents ni de l’ordre', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      const submit = await search(fixture, 'turing ALAN');
      // Rien n'est filtré tant que la recherche n'est pas lancée.
      expect(students(fixture)).toEqual(['Alan Turing', 'Ada Lovelace']);
      submit();
      expect(students(fixture)).toEqual(['Alan Turing']);
      expect(fixture.nativeElement.textContent).toContain('1 élève sur 2');
      (await search(fixture, 'lövélace'))();
      expect(students(fixture)).toEqual(['Ada Lovelace']);
      (await search(fixture, 'STU-2'))();
      expect(students(fixture)).toEqual(['Alan Turing']);
      http.verify();
    });

    it('cumule la recherche par nom avec les autres filtres et l’efface avec eux', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      (await search(fixture, 'ada'))();
      choose(fixture, '#outstanding-fee-type', 'type-2');
      expect(students(fixture)).toEqual(['Ada Lovelace']);
      expect(chargesOf(fixture)).toEqual(['Cantine T1']);
      choose(fixture, '#outstanding-overdue', 'overdue');
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('Aucun élève ne correspond à ces filtres.');
      [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Effacer les filtres')!.click();
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
      expect(students(fixture).length).toBe(2);
      expect(root.querySelector<HTMLInputElement>('#outstanding-search')!.value).toBe('');
      http.verify();
    });

    it('indique l’absence de résultat et efface les filtres', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      choose(fixture, '#outstanding-fee-type', 'type-1');
      choose(fixture, '#outstanding-overdue', 'overdue');
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('Aucun élève ne correspond à ces filtres.');
      [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Effacer les filtres')!.click();
      fixture.detectChanges();
      expect(students(fixture).length).toBe(2);
      http.verify();
    });

    it('désactive le filtre par type sans la liste des frais', async () => {
      const { fixture, http } = mount();
      settle(http, [charge]);
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector<HTMLSelectElement>('#outstanding-fee-type')!.disabled).toBeTrue();
      expect(root.textContent).toContain('Le filtre par type demande la consultation des frais');
      http.verify();
    });

    it('réinitialise les filtres au changement d’année', async () => {
      const { fixture, http } = mountFiltered();
      await fixture.whenStable();
      choose(fixture, '#outstanding-overdue', 'overdue');
      (await search(fixture, 'ada'))();
      fixture.componentRef.setInput('academicYearId', 'year-2');
      fixture.detectChanges();
      expect(fixture.componentInstance['overdueFilter']()).toBe('');
      expect(fixture.componentInstance['searchTerm']()).toBe('');
      http.expectOne(r => r.url.endsWith('/establishments/school/payment-methods')).flush([]);
      http.expectOne(r => r.url.endsWith('/school-years/year-2/tuition-fees/outstanding')).flush([]);
      http.verify();
    });
  });

  it('n’interroge pas les créances sans la permission de lecture', () => {
    const { fixture, http } = mount(['can_tuition_read']);
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([]);
    http.expectNone((request) => request.url.endsWith('/tuition-fees/outstanding'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aucun solde impayé');
    http.verify();
  });
});
