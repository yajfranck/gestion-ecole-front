import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionUsageComponent } from './subscription-usage.component';

describe('SubscriptionUsageComponent', () => {
  it('distingue limite, illimité et limite atteinte', async () => {
    TestBed.configureTestingModule({ imports: [SubscriptionUsageComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(SubscriptionUsageComponent);
    fixture.componentRef.setInput('subscription', subscriptionFixture());
    await fixture.whenStable();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('dd:first-of-type')].map(item => item.textContent?.trim());
    expect(rows).toEqual(['40 sur 100', '12 · illimité', '1 sur 1 · limite atteinte']);
    expect(fixture.nativeElement.querySelectorAll('progress').length).toBe(2);
  });
});
