import { SCHOOL_MODULES, SchoolModule, SchoolModules } from '../models/school-module/school-module.model';

export function schoolModulesFixture(id: string, disabled: SchoolModule[] = [], unlicensed: SchoolModule[] = []): SchoolModules {
  return {
    establishmentId: id, establishmentCode: id.toUpperCase(), establishmentName: `École ${id}`,
    modules: SCHOOL_MODULES.map(({ code }) => ({ module: code, enabled: !disabled.includes(code), licensed: !unlicensed.includes(code) }))
  };
}
