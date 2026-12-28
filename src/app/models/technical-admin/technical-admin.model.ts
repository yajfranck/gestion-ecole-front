/** Invitation envoyée, compte actif ou accès désactivé. */
export type TechnicalAdminStatus = 'INVITED' | 'ACTIVE' | 'DISABLED';

export interface TechnicalAdmin {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: TechnicalAdminStatus;
  /** Un compte existe : l'invitation a été acceptée, même si l'accès est désactivé ensuite. */
  activated: boolean;
  invitationExpiresAt: string | null;
  createdAt: string;
}

export interface CreateTechnicalAdminRequest {
  firstName: string;
  lastName: string;
  email: string;
}
