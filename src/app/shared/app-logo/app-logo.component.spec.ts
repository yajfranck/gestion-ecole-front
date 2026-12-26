import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppLogoComponent } from './app-logo.component';

describe('AppLogoComponent', () => {
  it('reste décoratif et s’adapte aux fonds sombres', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(AppLogoComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.classList).not.toContain('is-inverted');
    fixture.componentRef.setInput('inverted', true);
    fixture.detectChanges();
    expect(host.classList).toContain('is-inverted');
  });
});
