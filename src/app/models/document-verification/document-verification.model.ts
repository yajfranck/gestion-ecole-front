export interface DocumentVerification {
  type: 'PAYMENT_RECEIPT' | 'ENROLLMENT_CERTIFICATE' | 'REPORT_CARD';
  status: 'VALID' | 'PARTIALLY_REVERSED' | 'CANCELLED';
  establishmentName: string;
  establishmentCode: string;
  academicYearName: string;
  reference: string;
  studentName: string;
  /** Frais payé ou classe, selon le document. */
  subject: string;
  amount: number | null;
  currency: string | null;
  reversedAmount: number | null;
  recordedAt: string;
}
