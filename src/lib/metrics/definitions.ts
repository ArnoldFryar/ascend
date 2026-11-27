/**
 * Metric registry. Every number ASCEND displays is defined here with its methodology.
 * The same definitions are seeded into public.metric_definitions (see supabase/migrations/*_seed.sql);
 * tests/metrics-registry.test.ts keeps the two in sync.
 */

export type MetricCategory = 'leading' | 'lagging' | 'diagnostic';
export type MetricDirection = 'higher_better' | 'lower_better' | 'target';
export type Objectivity = 'objective' | 'rubric' | 'self_report' | 'ai_estimate';

export interface MetricDefinition {
  key: string;
  name: string;
  description: string;
  methodology: string;
  unit: string;
  direction: MetricDirection;
  category: MetricCategory;
  objectivity: Objectivity;
  /** Minimum data needed before a value is shown instead of "Insufficient data". */
  minimumData: string;
}

export const METRICS = {
  'training.adherence': {
    key: 'training.adherence',
    name: 'Training adherence',
    description: 'Share of planned training that was done in the window.',
    methodology:
      'Sum of credit / number of planned sessions. Completed = 1, partial = 0.5, skipped or missed = 0. ' +
      'Planned sessions still open on a past date count as missed. Excluded: sessions on recovery or rest days, non-essential sessions on minimum viable days, ' +
      'sessions moved to another day, ad hoc sessions not generated from a planned activity, and sessions still open today or later. ' +
      'Default window: last 7 days including today.',
    unit: '%',
    direction: 'higher_better',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'At least 3 resolved planned sessions in the window.',
  },
  'training.minutes': {
    key: 'training.minutes',
    name: 'Time invested',
    description: 'Actual training minutes logged.',
    methodology: 'Sum of actual_minutes on completed and partial sessions in the window. Planned minutes are never substituted for missing actuals.',
    unit: 'min',
    direction: 'higher_better',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'Any completed session.',
  },
  'training.frequency': {
    key: 'training.frequency',
    name: 'Training frequency',
    description: 'Days with at least one completed or partial session.',
    methodology: 'Count of distinct dates in the window with one or more completed or partial sessions.',
    unit: 'days',
    direction: 'higher_better',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'None. Zero is a valid value once sessions are planned.',
  },
  'training.planned_vs_actual': {
    key: 'training.planned_vs_actual',
    name: 'Planned vs actual time',
    description: 'Actual minutes as a share of planned minutes for resolved sessions.',
    methodology: 'Sum of actual_minutes / sum of planned_minutes across resolved planned sessions in the window (same exclusions as adherence).',
    unit: '%',
    direction: 'target',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'At least 3 resolved planned sessions with planned minutes.',
  },
  'assessment.frequency': {
    key: 'assessment.frequency',
    name: 'Assessment frequency',
    description: 'Benchmark assessments taken in the last 30 days.',
    methodology: 'Count of assessment_results with purpose = benchmark taken in the last 30 days. Practice results are excluded.',
    unit: 'count',
    direction: 'higher_better',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'None.',
  },
  'learning.consistency': {
    key: 'learning.consistency',
    name: 'Learning consistency',
    description: 'Weeks out of the last 4 with learning activity.',
    methodology: 'A week counts when it has a completed learning or reading session, or at least one spaced-repetition review.',
    unit: 'weeks of 4',
    direction: 'higher_better',
    category: 'leading',
    objectivity: 'objective',
    minimumData: 'None.',
  },
  'competency.gap': {
    key: 'competency.gap',
    name: 'Competency gap',
    description: 'Total levels between current and target across assessed competencies.',
    methodology:
      'Sum over assessed competencies of max(target_level - current_level, 0). Unassessed competencies are excluded and reported separately; they are never treated as level 0 or 1.',
    unit: 'levels',
    direction: 'lower_better',
    category: 'lagging',
    objectivity: 'rubric',
    minimumData: 'At least 1 assessed competency.',
  },
  'competency.level_changes': {
    key: 'competency.level_changes',
    name: 'Evidenced level changes',
    description: 'Competency level increases recorded with evidence in the last 90 days.',
    methodology: 'Count of competency_level_changes rows where to_level > from_level (or from unassessed) in the last 90 days. Every change requires evidence against defined criteria.',
    unit: 'count',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'rubric',
    minimumData: 'None.',
  },
  'assessment.benchmark_change': {
    key: 'assessment.benchmark_change',
    name: 'Benchmark change',
    description: 'Change between the first and latest benchmark of the same assessment version.',
    methodology:
      'For each assessment version: latest benchmark score_pct minus the mean of the first two benchmarks (or the first, if only two exist). ' +
      'Only benchmark results of the same version are compared, so difficulty and method match. Practice results are excluded.',
    unit: 'pts',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'rubric',
    minimumData: 'At least 2 benchmark results of the same version.',
  },
  'assessment.velocity': {
    key: 'assessment.velocity',
    name: 'Improvement velocity',
    description: 'Trend of benchmark scores per 30 days.',
    methodology: 'Ordinary least-squares slope of score_pct against time for benchmark results of one version, scaled to points per 30 days.',
    unit: 'pts / 30d',
    direction: 'higher_better',
    category: 'diagnostic',
    objectivity: 'rubric',
    minimumData: 'At least 3 benchmark results of the same version spanning 14 days or more.',
  },
  'assessment.plateau': {
    key: 'assessment.plateau',
    name: 'Plateau',
    description: 'Flags an assessment whose recent comparable benchmarks show little change.',
    methodology:
      'Plateau when the last 4 benchmarks of one version span at most 5 points (max - min) and at least 21 days. ' +
      'This describes the scores only; it does not identify a cause.',
    unit: 'flag',
    direction: 'target',
    category: 'diagnostic',
    objectivity: 'rubric',
    minimumData: 'At least 4 benchmark results of the same version spanning 21 days.',
  },
  'retention.recall_rate': {
    key: 'retention.recall_rate',
    name: 'Delayed recall rate',
    description: 'Share of spaced-repetition reviews recalled after at least a day.',
    methodology: 'Reviews with grade >= 3 / all reviews where days_since_last >= 1, over the last 30 days. Same-day re-reviews are excluded.',
    unit: '%',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'self_report',
    minimumData: 'At least 20 delayed reviews in 30 days.',
  },
  'goals.on_track': {
    key: 'goals.on_track',
    name: 'Goals on track',
    description: 'Share of active goals that are on track or completed.',
    methodology:
      'Goal status uses documented rules (see Goals). Paused and abandoned goals are excluded. Goals without a target date or measurable target are reported as "Not measurable" and excluded from the rate.',
    unit: '%',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'objective',
    minimumData: 'At least 1 measurable active goal.',
  },
  'analytics.time_without_change': {
    key: 'analytics.time_without_change',
    name: 'Time without measured change',
    description: 'Competencies with substantial training time but no benchmark improvement.',
    methodology:
      'For each competency: training minutes in the last 30 days, and the benchmark change over the same 30 days for linked assessments. ' +
      'Flagged when minutes >= 240 and benchmark change <= 2 points across at least 2 comparable benchmarks. Correlation only: this does not show the training caused or failed to cause anything.',
    unit: 'flag',
    direction: 'target',
    category: 'diagnostic',
    objectivity: 'objective',
    minimumData: 'At least 2 comparable benchmarks in the window for a linked assessment.',
  },
  'index.development': {
    key: 'index.development',
    name: 'Development index',
    description: 'Optional composite of adherence, benchmark scores, recall, and goals.',
    methodology:
      'Weighted mean of the available components on 0-100 scales: adherence %, mean of latest benchmark score_pct per assessment, delayed recall %, and goals on track %. ' +
      'Weights are set in Settings. Components with insufficient data are dropped and the remaining weights renormalised; the index is not shown with fewer than 2 components. ' +
      'It summarises; it is not a measure of capability.',
    unit: '0-100',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'objective',
    minimumData: 'At least 2 components with sufficient data.',
  },
  'readiness.daily': {
    key: 'readiness.daily',
    name: 'Training readiness',
    description: 'Self-reported energy and time available today.',
    methodology:
      'Shown as reported: energy (1-5) and available minutes from today\'s check-in, plus training load (actual minutes over the last 3 days vs the 28-day daily average). No physiological measurement is implied.',
    unit: 'label',
    direction: 'target',
    category: 'leading',
    objectivity: 'self_report',
    minimumData: 'Today\'s check-in.',
  },
  'communication.verbal_edge_score': {
    key: 'communication.verbal_edge_score',
    name: 'Verbal Edge rubric score',
    description: 'Score from Verbal Edge\'s on-device rubric for a spoken answer.',
    methodology:
      'Imported as reported by Verbal Edge (weighted rubric, 0-100). The rubric matches words, not meaning; imported as practice with medium confidence. Only scored attempts are imported as results.',
    unit: '0-100',
    direction: 'higher_better',
    category: 'lagging',
    objectivity: 'rubric',
    minimumData: 'Imported scored attempts.',
  },
} as const satisfies Record<string, MetricDefinition>;

export type MetricKey = keyof typeof METRICS;

export const metricList = (): MetricDefinition[] => Object.values(METRICS);
