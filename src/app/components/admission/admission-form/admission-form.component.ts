import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Admission, AdmissionClass, AdmissionDetail, AdmissionDetails } from '../../../models/admission/admission.model';
import { GUARDIAN_RELATIONSHIPS, GuardianRelationship } from '../../../models/guardian/guardian.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionError } from '../../../shared/admission-error';
import { toLocalInput } from '../../../shared/local-date-time';

/** Informations de l'enfant : crée la demande, ou modifie celle qui est fournie. */
@Component({
  selector: 'app-admission-form',
  imports: [FormsModule],
  templateUrl: './admission-form.component.html',
  styleUrl: './admission-form.component.css'
})
export class AdmissionFormComponent implements OnInit {
  private readonly api = inject(AdmissionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly classes = input.required<AdmissionClass[]>();
  readonly request = input<Admission | null>(null);
  /** Téléphone du compte, proposé pour une nouvelle demande et modifiable. */
  readonly defaultPhone = input<string | null>(null);
  readonly saved = output<AdmissionDetail>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly relationships = Object.entries(GUARDIAN_RELATIONSHIPS);
  protected readonly today = toLocalInput(new Date().toISOString()).slice(0, 10);
  protected readonly submitLabel = computed(() => this.saving() ? 'Enregistrement…' : this.request() ? 'Enregistrer' : 'Continuer vers les pièces');
  protected draft = { childFirstName: '', childLastName: '', childDateOfBirth: '', requestedClassId: '', relationship: '' as GuardianRelationship | '', phone: '', message: '' };

  /** Classe d'une ancienne demande, ou archivée depuis : le parent doit en choisir une autre. */
  protected readonly previousClass = computed(() => {
    const item = this.request();
    return item && !this.classes().some(offered => offered.id === item.requestedClassId) ? item.requestedLevel : null;
  });

  ngOnInit(): void {
    const item = this.request();
    if (item) this.draft = { childFirstName: item.childFirstName, childLastName: item.childLastName, childDateOfBirth: item.childDateOfBirth,
      requestedClassId: this.previousClass() ? '' : item.requestedClassId ?? '', relationship: item.relationship, phone: item.phone, message: item.message ?? '' };
    else this.draft.phone = this.defaultPhone() ?? '';
  }

  protected save(): void {
    if (this.saving()) return;
    const { relationship, message, ...rest } = this.draft;
    const values = { ...rest, childFirstName: rest.childFirstName.trim(), childLastName: rest.childLastName.trim(), phone: rest.phone.trim() };
    if (!relationship || Object.values(values).some(value => !value)) { this.error.set('Renseignez tous les champs obligatoires.'); return; }
    const details: AdmissionDetails = { ...values, relationship, message: message.trim() || null };
    const current = this.request();
    this.setSaving(true);
    this.error.set(null);
    (current ? this.api.update(current.id, details) : this.api.create(this.establishmentId(), details)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => { this.setSaving(false); this.saved.emit(detail); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(admissionError(error)); }
    });
  }

  private setSaving(value: boolean): void { this.saving.set(value); this.busyChange.emit(value); }
}
