import { EducationSubsystem, EstablishmentType } from '../models/establishment/establishment.model';

export interface EstablishmentTypeOption {
  value: EstablishmentType;
  label: string;
  /** Classes amorcées par le serveur à la création (doc-api, POST /establishments). */
  classes: string;
}

export interface SubsystemGroup {
  subsystem: EducationSubsystem;
  label: string;
  options: EstablishmentTypeOption[];
}

/** Ordre et regroupement du contrat : francophone puis anglophone. */
export const ESTABLISHMENT_TYPE_GROUPS: readonly SubsystemGroup[] = [
  {
    subsystem: 'FRANCOPHONE',
    label: 'Sous-système francophone',
    options: [
      { value: 'MATERNELLE', label: 'Maternelle', classes: 'PS, MS, GS' },
      { value: 'PRIMAIRE', label: 'Primaire', classes: 'SIL à CM2' },
      { value: 'COLLEGE', label: 'Collège', classes: 'Privé · 6e à Terminale' },
      { value: 'LYCEE', label: 'Lycée', classes: 'Public · 6e à Terminale' }
    ]
  },
  {
    subsystem: 'ANGLOPHONE',
    label: 'Sous-système anglophone',
    options: [
      { value: 'NURSERY', label: 'Nursery', classes: 'Nursery 1 et 2' },
      { value: 'PRIMARY', label: 'Primary', classes: 'Class 1 à 6' },
      { value: 'SECONDARY', label: 'Secondary', classes: 'Form 1 à 5' },
      { value: 'HIGH_SCHOOL', label: 'High school', classes: 'Lower et Upper sixth' }
    ]
  }
];

const ORDER = ESTABLISHMENT_TYPE_GROUPS.flatMap((group) => group.options);

/** Trie et dédoublonne selon l'ordre du contrat. */
export function normalizeEstablishmentTypes(types: readonly EstablishmentType[]): EstablishmentType[] {
  return ORDER.map((option) => option.value).filter((value) => types.includes(value));
}

export function establishmentTypeLabel(type: EstablishmentType): string {
  return ORDER.find((option) => option.value === type)?.label ?? type;
}

export function formatEstablishmentTypes(types: readonly EstablishmentType[] | null | undefined): string {
  return normalizeEstablishmentTypes(types ?? []).map(establishmentTypeLabel).join(', ');
}

export function sameEstablishmentTypes(a: readonly EstablishmentType[], b: readonly EstablishmentType[]): boolean {
  const left = normalizeEstablishmentTypes(a);
  const right = normalizeEstablishmentTypes(b);
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
