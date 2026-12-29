import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  GUARDIAN_CONFLICT_MESSAGES,
  GUARDIAN_RELATIONSHIPS,
  type Guardian,
  type GuardianConflictCode,
  type GuardianRelationship,
  type UpdateGuardianRequest
} from '../../../models/guardian/guardian.model';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { GUARDIAN_INVITATION_NOT_SENT, invitationNotSent } from '../../../shared/invitation-error';
import { apiError } from '../../../shared/api-error';

@Component({selector:'app-guardian-contact-editor',imports:[FormsModule],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./guardian-contact-editor.component.html',styleUrl:'./guardian-contact-editor.component.css'})
export class GuardianContactEditorComponent {
  readonly establishmentId=input.required<string>();readonly studentId=input.required<string>();readonly guardian=input.required<Guardian>();readonly updated=output<Guardian>();
  private readonly api=inject(GuardianService);private readonly destroy=inject(DestroyRef);
  protected readonly saving=signal(false);protected readonly error=signal<string|null>(null);private readonly toast=inject(ToastService);
  protected firstName='';protected lastName='';protected email='';
  protected phone='';protected postalAddress='';protected relationship:GuardianRelationship|''='';protected readonly relationships=Object.entries(GUARDIAN_RELATIONSHIPS);
  constructor(){effect(()=>{const g=this.guardian();this.firstName=g.firstName;this.lastName=g.lastName;this.email=g.email??'';this.phone=g.phone??'';this.postalAddress=g.postalAddress??'';this.relationship=g.relationship??'';});}

  /** Corps partiel : seuls les champs modifiés partent, un champ absent conserve sa valeur. */
  private changes(): UpdateGuardianRequest | null {
    const current=this.guardian();const request:UpdateGuardianRequest={};
    const firstName=this.firstName.trim(),lastName=this.lastName.trim(),email=this.email.trim();
    if(firstName!==current.firstName)request.firstName=firstName;
    if(lastName!==current.lastName)request.lastName=lastName;
    if(email!==(current.email??''))request.email=email;
    // Chaîne vide : le serveur efface le téléphone et l'adresse, qui ne valent que pour cet élève.
    if(this.phone.trim()!==(current.phone??''))request.phone=this.phone.trim();
    if(this.postalAddress.trim()!==(current.postalAddress??''))request.postalAddress=this.postalAddress.trim();
    if((this.relationship||null)!==(current.relationship??null))request.relationship=this.relationship||null;
    return Object.keys(request).length?request:null;
  }

  private invalid(request:UpdateGuardianRequest):string|null {
    if(request.firstName!==undefined && (!request.firstName || request.firstName.length>100))return 'Le prénom du tuteur est obligatoire, avec 100 caractères maximum.';
    if(request.lastName!==undefined && (!request.lastName || request.lastName.length>100))return 'Le nom du tuteur est obligatoire, avec 100 caractères maximum.';
    // L'e-mail est l'identifiant d'accès du tuteur : il peut être corrigé, jamais effacé.
    if(request.email!==undefined && (!request.email || request.email.length>254 || !/^\S+@\S+\.\S+$/.test(request.email)))return 'Saisissez une adresse e-mail valide de 254 caractères maximum ; elle ne peut pas être effacée.';
    if(request.phone!=null && request.phone.length>40)return 'Le téléphone est limité à 40 caractères.';
    if(request.postalAddress!=null && request.postalAddress.length>254)return 'L’adresse postale est limitée à 254 caractères.';
    return null;
  }

  protected save():void {
    if(this.saving())return;
    const request=this.changes();
    if(!request){this.error.set(null);return;}
    const invalid=this.invalid(request);
    if(invalid){this.error.set(invalid);return;}
    this.saving.set(true);this.error.set(null);
    this.api.updateGuardian(this.establishmentId(),this.studentId(),this.guardian().id,request)
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:g=>{this.saving.set(false);this.toast.success('La fiche du tuteur a été enregistrée.');this.updated.emit(g);},
        error:error=>{this.saving.set(false);
          // Modification enregistrée malgré l'e-mail non parti : reprendre les valeurs saisies.
          if(invitationNotSent(error)){this.toast.warning(GUARDIAN_INVITATION_NOT_SENT);this.updated.emit({...this.guardian(),...request});return;}
          this.error.set(this.conflict(error)??apiError(error));}});
  }

  /** Refus 409 : rien n'est enregistré, le message nomme la cause exacte. */
  private conflict(error:unknown):string|null {
    if(!(error instanceof HttpErrorResponse) || error.status!==409)return null;
    const code=(error.error as {code?:GuardianConflictCode}|null)?.code;
    return code && code in GUARDIAN_CONFLICT_MESSAGES ? GUARDIAN_CONFLICT_MESSAGES[code] : null;
  }
}
