export type PaymentOrderMode = 'FULL_PAYMENT' | 'DUE_INSTALLMENTS';
export interface PaymentOrderType { readonly feeTypeId: string; readonly name: string; readonly priority: number; readonly blocking: boolean }
export interface PaymentOrderConfiguration { readonly enabled: boolean; readonly mode: PaymentOrderMode; readonly version: number; readonly feeTypes: readonly PaymentOrderType[] }
export interface BlockingFee { readonly chargeId: string; readonly name: string; readonly priority: number; readonly remainingDue: number; readonly remainingTotal: number; readonly currency: string }
export interface PaymentEligibility { readonly enabled: boolean; readonly mode: PaymentOrderMode; readonly priority: number; readonly blocked: boolean; readonly blockingFees: readonly BlockingFee[] }
