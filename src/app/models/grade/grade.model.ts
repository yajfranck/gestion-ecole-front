export interface GradeMention { minimum: number; label: string }
export interface WeightedPeriod { periodId: string; weight: number }
export interface GradeTerm { id: string | null; name: string; periods: WeightedPeriod[] }
export interface GradePeriod { id: string; name: string; startsOn: string; endsOn: string }

export interface GradingSettingsRequest {
  scale: number;
  passingAverage: number;
  mentions: GradeMention[];
  terms: GradeTerm[];
}

export interface GradingSettings extends GradingSettingsRequest { periods: GradePeriod[] }

/** `coefficient` : `null` tant qu'il n'est pas fixé ; il compte alors pour 1. */
export interface SubjectCoefficient { subjectId: string; subjectName: string; coefficient: number | null }

export interface AssessmentRequest {
  subjectId: string;
  periodId: string;
  title: string;
  assessedOn: string;
  maxScore: number;
  weight: number;
}

export interface Assessment extends AssessmentRequest {
  id: string;
  classroomId: string;
  version: number;
  recordedScores: number;
}

export interface StudentScore { studentId: string; studentNumber: string; firstName: string; lastName: string; score: number | null; absent: boolean }
export interface ScoreSheet { assessment: Assessment; scores: StudentScore[] }
export interface SaveScoresRequest { expectedVersion: number; scores: { studentId: string; score: number | null; absent: boolean }[] }

export interface ReportCardLine {
  subjectId: string;
  subject: string;
  teacher: string | null;
  coefficient: number;
  periods: { name: string; average: number | null }[];
  average: number | null;
  points: number | null;
  rank: number | null;
  classAverage: number | null;
  lowest: number | null;
  highest: number | null;
  mention: string | null;
}

export interface ReportCard {
  studentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  className: string;
  classroomName: string;
  academicYearName: string;
  scopeName: string;
  scale: number;
  passingAverage: number;
  lines: ReportCardLine[];
  totalPoints: number;
  totalCoefficients: number;
  average: number | null;
  rank: number | null;
  rankedCount: number;
  studentCount: number;
  classAverage: number | null;
  lowestAverage: number | null;
  highestAverage: number | null;
  mention: string | null;
  justifiedAbsences: number;
  unjustifiedAbsences: number;
  appreciation: string | null;
  decision: string | null;
}

/** `scopeId` : une période du calendrier ou un trimestre des réglages. */
export interface ClassResults {
  classroomId: string;
  classroomName: string;
  className: string;
  scopeId: string;
  scopeName: string;
  published: boolean;
  cards: ReportCard[];
}

export interface CouncilEntry { studentId: string; appreciation: string | null; decision: string | null }
export interface GuardianReportCard { id: string; publishedAt: string; content: ReportCard }

export interface GradeScope { establishmentId: string; academicYearId: string }
