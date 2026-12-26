import { establishmentSection } from './feature-permissions';

describe('establishmentSection', () => {
  const base = '/establishments/school-1';

  it('nomme les rubriques comme la navigation et signale celles d’une année', () => {
    expect(establishmentSection(`${base}/students`)).toEqual({ label: 'Élèves', year: false });
    expect(establishmentSection(`${base}/team/roles`)).toEqual({ label: 'Rôles', year: false });
    expect(establishmentSection(`${base}/school-years/year-1/finance?view=fees`)).toEqual({ label: 'Finances', year: true });
    expect(establishmentSection(`${base}/school-years/year-1/enrollments`)).toEqual({ label: 'Inscriptions', year: true });
    expect(establishmentSection(`${base}/school-years/year-1/attendance/history/student-1`)).toEqual({ label: 'Présences et absences', year: true });
  });

  it('ne nomme pas la page de configuration ni une adresse inconnue', () => {
    expect(establishmentSection(`${base}?edit=1`)).toBeNull();
    expect(establishmentSection(`${base}/school-years/year-1/inconnu`)).toBeNull();
  });
});
