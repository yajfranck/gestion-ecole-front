import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { GUARDIAN_RELATIONSHIPS, type Guardian, type GuardianRelationship } from '../../../models/guardian/guardian.model';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { apiError } from '../../../shared/api-error';

@Component({selector:'app-guardian-contact-editor',imports:[FormsModule],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./guardian-contact-editor.component.html',styleUrl:'./guardian-contact-editor.component.css'})
export class GuardianContactEditorComponent {
  readonly establishmentId=input.required<string>();readonly studentId=input.required<string>();readonly guardian=input.required<Guardian>();readonly updated=output<Guardian>();
  private readonly api=inject(GuardianService);private readonly destroy=inject(DestroyRef);
  protected readonly saving=signal(false);protected readonly error=signal<string|null>(null);protected readonly success=signal(false);
  protected phone='';protected postalAddress='';protected relationship:GuardianRelationship|''='';protected readonly relationships=Object.entries(GUARDIAN_RELATIONSHIPS);
  constructor(){effect(()=>{const g=this.guardian();this.phone=g.phone??'';this.postalAddress=g.postalAddress??'';this.relationship=g.relationship??'';});}
  protected save():void {
    if(this.saving() || this.phone.length>40 || this.postalAddress.length>254)return;
    this.saving.set(true);this.error.set(null);this.success.set(false);
    this.api.updateContact(this.establishmentId(),this.studentId(),this.guardian().id,{phone:this.phone.trim()||null,postalAddress:this.postalAddress.trim()||null,relationship:this.relationship||null})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({next:g=>{this.saving.set(false);this.success.set(true);this.updated.emit(g);},error:error=>{this.saving.set(false);this.error.set(apiError(error));}});
  }
}
