import { INTL_LOCALE, LANGUAGE } from '../i18n/language';
import { apiError, apiErrorCode } from './api-error';

const FORMAT = new Intl.NumberFormat(INTL_LOCALE, { maximumFractionDigits: 2 });

/** « 12,5 », ou un tiret sans note. */
export function formatGrade(value: number | null | undefined): string { return value === null || value === undefined ? '—' : FORMAT.format(value); }

export function formatRank(rank: number | null): string { return rank === null ? '—' : LANGUAGE === 'en' ? englishRank(rank) : rank === 1 ? '1er' : `${rank}e`; }

function englishRank(rank: number): string {
  const suffix = rank % 100 >= 11 && rank % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][rank % 10] ?? 'th';
  return `${rank}${suffix}`;
}

export function gradeError(error: unknown): string {
  switch (apiErrorCode(error)) {
    case 'GRADES_PUBLISHED': return 'Les bulletins de cette période sont publiés. Retirez leur publication avant de modifier.';
    case 'SCORES_CHANGED': return 'Ces notes ont été modifiées par une autre personne. Rechargez-les, puis reportez vos changements.';
    case 'NOTHING_TO_PUBLISH': return 'Aucune note n’est enregistrée pour cette salle et cette période.';
    case 'NOT_YOUR_SUBJECT': return 'Seul l’enseignant de cette matière dans cette salle peut saisir ses notes.';
    default: return apiError(error);
  }
}
