import { Admission, AdmissionDetail, AdmissionRequiredFee } from '../models/admission/admission.model';

export function admissionFixture(changes: Partial<Admission> = {}): Admission {
  return { id: 'r1', establishmentId: 'school', establishmentName: 'École Exemple', status: 'DRAFT', childFirstName: 'Zoé', childLastName: 'Exemple', childDateOfBirth: '2018-04-02', requestedClassId: 'ce1', requestedLevel: 'CE1',
    guardianName: 'Awa Exemple', guardianEmail: 'awa@example.test', relationship: 'MOTHER', phone: '600000000', message: null, schoolMessage: null, studentId: null, createdAt: '2026-12-01T08:00:00Z', submittedAt: null, decidedAt: null, ...changes };
}

export function admissionDetailFixture(changes: Partial<Admission> = {}, withDocument = false): AdmissionDetail {
  return { request: admissionFixture(changes),
    file: { open: true, instructions: null, documentTypes: [{ id: 'birth', label: 'Acte de naissance', instructions: null, required: true }, { id: 'photo', label: 'Photo', instructions: null, required: false }] },
    classes: [{ id: 'ce1', name: 'CE1', series: null }, { id: 'ce2', name: 'CE2', series: 'Bilingue' }],
    documents: withDocument ? [{ id: 'd1', documentTypeId: 'birth', label: 'Acte de naissance', fileName: 'acte.pdf', mediaType: 'application/pdf', size: 10, uploadedAt: '2026-12-01T08:00:00Z' }] : [],
    requiredFees: [] };
}

export function requiredFeeFixture(changes: Partial<AdmissionRequiredFee> = {}): AdmissionRequiredFee {
  return { academicYearId: 'year', academicYearName: '2026-2027', feeTypeId: 'pre', feeTypeName: 'Préinscription', name: 'Préinscription', amount: 10000, balance: 10000, currency: 'XAF', enrollmentRequired: false, settled: false, ...changes };
}
