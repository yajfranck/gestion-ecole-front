export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'UNCLE' | 'AUNT' | 'SIBLING' | 'OTHER';
export const GUARDIAN_RELATIONSHIPS: Readonly<Record<GuardianRelationship,string>> = {FATHER:'Père',MOTHER:'Mère',UNCLE:'Oncle',AUNT:'Tante',SIBLING:'Frère / sœur',OTHER:'Autre'};
export interface Guardian {
  phone?: string | null;
  postalAddress?: string | null;
  relationship?: GuardianRelationship | null;
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export type LinkGuardianRequest = Pick<Guardian, 'firstName' | 'lastName' | 'email' | 'phone' | 'postalAddress' | 'relationship'>;

export interface GuardianLink {
  guardian: Guardian;
  accessStatus: 'INVITATION_SENT' | 'ACCESS_ALREADY_ACTIVE';
}

export interface GuardianChild {
  id: string;
  establishmentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
}

export interface AcceptGuardianInvitationRequest {
  token: string;
  password: string;
}
