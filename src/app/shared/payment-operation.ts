/** Preserve the key after a network failure so retrying cannot collect twice. */
export class PaymentOperation {
  private payload = '';
  private key = '';
  forRequest(request: unknown): string {
    const payload = JSON.stringify(request);
    if (!this.key || payload !== this.payload) { this.payload = payload; this.key = crypto.randomUUID(); }
    return this.key;
  }
  complete(): void { this.payload = ''; this.key = ''; }
}
