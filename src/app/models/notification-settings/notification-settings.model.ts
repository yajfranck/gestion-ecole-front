export interface NotificationSettingsRequest {
  smsAbsence: boolean;
  smsPaymentReminder: boolean;
  smsReportCard: boolean;
  /** Au-delà, les SMS du mois ne partent plus ; les notifications de l'application continuent. */
  monthlySmsLimit: number;
}

export interface NotificationSettings extends NotificationSettingsRequest {
  smsAvailable: boolean;
  smsUsedThisMonth: number;
  smsFailedThisMonth: number;
}
