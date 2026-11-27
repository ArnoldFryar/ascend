// Row shapes for the tables the app reads. Mirrors supabase/migrations.

export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type GoalHorizon = 'vision' | 'annual' | 'quarterly' | 'ninety_day' | 'monthly' | 'weekly' | 'daily';
export type SessionStatus = 'planned' | 'in_progress' | 'completed' | 'partial' | 'skipped' | 'missed' | 'rescheduled';
export type DayMode = 'standard' | 'minimum_viable' | 'recovery' | 'rest';
export type AssessmentKind = 'baseline' | 'recurring' | 'custom' | 'timed' | 'knowledge' | 'practical' | 'self' | 'external' | 'ai_assisted';
export type ScoringMethod = 'percent' | 'points' | 'rubric' | 'raw_higher_better' | 'raw_lower_better';
export type EvaluatorType = 'self' | 'external' | 'ai' | 'automated' | 'import';
export type Confidence = 'high' | 'medium' | 'low';
export type DataSource =
  | 'manual' | 'verbal_edge' | 'stage_academy' | 'vitruvian' | 'google_calendar' | 'google_drive' | 'notion' | 'anki'
  | 'csv_import' | 'json_import' | 'ascend_cognitive' | 'ai';

export interface Profile {
  id: string;
  display_name: string | null;
  vision: string | null;
  timezone: string;
  daily_minutes: number | null;
  weekly_minutes: number | null;
  learning_methods: string[];
  existing_apps: string[];
  onboarded_at: string | null;
}

export interface Preferences {
  user_id: string;
  theme: 'system' | 'light' | 'dark';
  week_starts_on: number;
  ai_enabled: boolean;
  ai_provider: 'anthropic' | 'openai' | null;
  ai_allow_sensitive: boolean;
  ai_allow_recordings: boolean;
  ai_daily_request_limit: number;
  ai_monthly_token_budget: number;
  ai_tone: 'direct' | 'supportive' | 'analytical';
  notifications: Record<string, boolean>;
  daily_reminder_time: string | null;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  recording_retention_days: number | null;
  ai_output_retention_days: number | null;
  index_weights: Record<string, number>;
}

export interface Area {
  id: string;
  name: string;
  slug: string;
  color: string;
  sort_order: number;
  archived: boolean;
}

export interface Competency {
  id: string;
  area_id: string | null;
  parent_id: string | null;
  framework_id: string | null;
  name: string;
  description: string | null;
  required_skills: string[];
  current_level: number | null;
  target_level: number;
  priority: Priority;
  last_assessed_at: string | null;
  next_assessment_due: string | null;
  assessment_interval_days: number | null;
  archived: boolean;
}

export interface Criterion {
  id: string;
  competency_id: string;
  level: number;
  description: string;
  evidence_required: string | null;
  sort_order: number;
}

export interface Evidence {
  id: string;
  competency_id: string;
  criterion_id: string | null;
  kind: string;
  title: string;
  description: string | null;
  assessment_result_id: string | null;
  url: string | null;
  source: DataSource;
  observed_at: string;
}

export interface LevelChange {
  id: string;
  competency_id: string;
  from_level: number | null;
  to_level: number | null;
  rationale: string;
  evidence_ids: string[];
  created_at: string;
}

export interface Goal {
  id: string;
  parent_id: string | null;
  area_id: string | null;
  horizon: GoalHorizon;
  title: string;
  description: string | null;
  success_criteria: string | null;
  unit: string | null;
  baseline_value: number | null;
  target_value: number | null;
  current_value: number | null;
  start_date: string;
  target_date: string | null;
  manual_status: 'paused' | 'completed' | 'abandoned' | null;
  completed_at: string | null;
  sort_order: number;
}

export interface Milestone {
  id: string;
  goal_id: string;
  title: string;
  day_offset: number | null;
  due_date: string;
  target_value: number | null;
  completed_at: string | null;
}

export interface Activity {
  id: string;
  plan_id: string | null;
  area_id: string | null;
  competency_id: string | null;
  goal_id: string | null;
  depends_on_activity_id: string | null;
  title: string;
  description: string | null;
  kind: 'practice' | 'learning' | 'assessment' | 'workout' | 'review' | 'reading' | 'reflection';
  recurrence: 'once' | 'daily' | 'weekdays' | 'weekly';
  recurrence_days: number[];
  one_time_date: string | null;
  planned_minutes: number;
  priority: Priority;
  is_essential: boolean;
  minimum_minutes: number | null;
  preferred_start: string | null;
  window_start: string | null;
  window_end: string | null;
  weekly_target_sessions: number | null;
  active: boolean;
  sort_order: number;
  created_at?: string;
}

export interface Session {
  id: string;
  activity_id: string | null;
  area_id: string | null;
  competency_id: string | null;
  title: string;
  scheduled_date: string;
  scheduled_start: string | null;
  sort_order: number;
  planned_minutes: number | null;
  actual_minutes: number | null;
  status: SessionStatus;
  started_at: string | null;
  completed_at: string | null;
  quality: number | null;
  difficulty: number | null;
  focus: number | null;
  notes: string | null;
  evidence_url: string | null;
  rescheduled_to: string | null;
  rescheduled_from?: string | null;
  source: DataSource;
}

export interface DayPlan {
  id: string;
  date: string;
  mode: DayMode;
  energy: number | null;
  available_minutes: number | null;
  notes: string | null;
}

export interface Assessment {
  id: string;
  competency_id: string | null;
  area_id: string | null;
  name: string;
  kind: AssessmentKind;
  scoring_method: ScoringMethod;
  unit: string | null;
  recurrence_days: number | null;
  active: boolean;
}

export interface AssessmentVersion {
  id: string;
  assessment_id: string;
  version: number;
  methodology: string;
  instructions: string | null;
  difficulty: number;
  time_limit_seconds: number | null;
  max_score: number | null;
  created_at: string;
}

export interface Rubric {
  id: string;
  version_id: string;
  criterion: string;
  description: string | null;
  weight: number;
  max_points: number;
  sort_order: number;
}

export interface AssessmentResult {
  id: string;
  assessment_id: string;
  version_id: string;
  purpose: 'benchmark' | 'practice';
  evaluator: EvaluatorType;
  evaluator_name: string | null;
  testing_conditions: string | null;
  raw_results: Record<string, unknown>;
  raw_score: number | null;
  score_pct: number | null;
  duration_seconds: number | null;
  confidence: Confidence;
  limitations: string | null;
  feedback: string | null;
  recommendations: string | null;
  taken_at: string;
  source: DataSource;
  external_id: string | null;
}

export interface ReviewEvent {
  id: string;
  item_type: string;
  item_id: string;
  grade: number;
  days_since_last: number | null;
  reviewed_at: string;
}

export interface CorrectiveAction {
  id: string;
  kind: 'corrective' | 'preventive';
  competency_id: string | null;
  performance_gap: string;
  observed_problem: string | null;
  root_cause: string | null;
  action: string;
  responsible: string;
  due_date: string | null;
  verification_criteria: string | null;
  status: 'open' | 'in_progress' | 'done' | 'verified_effective' | 'ineffective' | 'cancelled';
  effectiveness_review: string | null;
  created_at: string;
}

export interface AiRecommendation {
  id: string;
  kind: string;
  provider: string;
  model: string;
  prompt_version: string;
  output: unknown;
  cited_records: CitedRecord[];
  status: 'proposed' | 'accepted' | 'dismissed' | 'applied' | 'failed' | 'rejected_validation';
  requires_approval: boolean;
  tokens_in: number;
  tokens_out: number;
  error: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface CitedRecord {
  table: string;
  id: string;
  label: string;
}

export interface IntegrationConfig {
  id: string;
  provider: string;
  status: 'not_configured' | 'configured' | 'error' | 'disabled';
  mode: string;
  settings: Record<string, unknown>;
  last_synced_at: string | null;
}

export interface SyncLog {
  id: string;
  integration_id: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | 'success' | 'partial' | 'failed';
  records_seen: number;
  records_created: number;
  records_duplicate: number;
  records_rejected: number;
  error: string | null;
}
