import { HttpErrorResponse } from '@angular/common/http';

/** Le serveur répond 409 pour plusieurs causes : seul `detail` les distingue. */
export function employeeConflict(error: HttpErrorResponse): string {
  switch (error.error?.detail) {
    case 'Employee already has an active access': return 'Ce membre du personnel dispose déjà d’un accès actif : aucune invitation n’est nécessaire.';
    case 'Employee is already active': return 'Ce membre du personnel est déjà actif. Actualisez la liste.';
    case 'Email is shared with an active employment in another establishment':
      return 'Cet e-mail sert aussi à un emploi actif dans un autre établissement. Il ne peut pas être modifié ici.';
    default: return 'Un membre du personnel possède déjà cet e-mail ou ce matricule.';
  }
}
