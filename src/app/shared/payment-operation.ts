import { randomId } from './random-id';

/** Preserve the key after a network failure so retrying cannot collect a payment or send a message twice. */
export class PaymentOperation {
  private payload = '';
  private key = '';
  forRequest(request: unknown): string {
    const payload = JSON.stringify(request);
    if (!this.key || payload !== this.payload) { this.payload = payload; this.key = randomId(); }
    return this.key;
  }
  complete(): void { this.payload = ''; this.key = ''; }
}
