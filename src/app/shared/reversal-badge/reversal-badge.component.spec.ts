import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReversalBadgeComponent } from './reversal-badge.component';

describe('ReversalBadgeComponent', () => {
  function text(reversed: number | null | undefined): string {
    TestBed.configureTestingModule({ imports: [ReversalBadgeComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ReversalBadgeComponent);
    fixture.componentRef.setInput('amount', 5000);
    fixture.componentRef.setInput('currency', 'XAF');
    fixture.componentRef.setInput('reversed', reversed);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!.trim();
  }

  it('n’affiche rien pour un paiement intact', () => expect(text(0)).toBe(''));
  it('distingue une correction totale d’une correction partielle', () => {
    expect(text(5000)).toBe('Annulé ou remboursé');
    TestBed.resetTestingModule();
    expect(text(2000)).toContain('Remboursé : 2');
  });
});
