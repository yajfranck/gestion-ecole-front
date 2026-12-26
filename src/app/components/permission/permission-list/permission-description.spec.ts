import { API_PERMISSIONS } from '../../../core/api-permissions';
import { describePermission, PERMISSION_DESCRIPTIONS_FR } from './permission-description';

describe('permission descriptions', () => {
  it('décrit en français chaque permission exigée par l’API', () => {
    const codes = new Set(API_PERMISSIONS.flatMap(rule => JSON.stringify(rule).match(/can_\w+/g) ?? []));
    expect(codes.size).toBeGreaterThan(100);
    expect([...codes].filter(code => !(code in PERMISSION_DESCRIPTIONS_FR))).toEqual([]);
  });

  it('remplace la description anglaise de l’API', () => {
    expect(describePermission({ code: 'can_announcement_create', description: 'Create announcement drafts' }))
      .toBe('Rédiger un brouillon d’annonce.');
  });

  it('uses the API description for a permission not yet documented by the frontend', () => {
    expect(describePermission({ code: 'future_permission', description: 'Future permission' }))
      .toBe('Future permission');
  });
});
