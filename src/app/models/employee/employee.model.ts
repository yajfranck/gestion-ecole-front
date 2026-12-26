import { EmployeeRole } from '../role/role.model';

export type { EmployeeRole } from '../role/role.model';

export interface Employee {
  id: string;
  /** Attribué par le serveur, jamais modifiable. */
  readonly employeeNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  positionId: string;
  positionName: string;
  enabled: boolean;
  establishmentAdmin: boolean;
  directRoleCodes: EmployeeRole[];
  roles: EmployeeRole[];
  establishmentId: string;
  loginEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeRequest {
  firstName: string;
  lastName: string;
  email: string;
  positionId: string;
}

export interface UpdateEmployeeRequest {
  firstName?: string;
  lastName?: string;
  email?: string;
  positionId?: string;
}

export interface EmployeeInvitationResponse {
  employeeId: string;
  /** `ACCESS_ALREADY_ACTIVE` : un compte existe déjà à cette adresse, il est rattaché sans nouvel e-mail. */
  status: 'INVITATION_SENT' | 'ACCESS_ALREADY_ACTIVE';
}

export interface AcceptEmployeeInvitationRequest {
  token: string;
  password: string;
}
