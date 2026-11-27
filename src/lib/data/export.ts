// Every user-owned table, in an order that can be restored parent-first.
export const EXPORT_TABLES = [
  'profiles', 'user_preferences', 'development_areas', 'competency_frameworks', 'competencies', 'competency_prerequisites',
  'competency_criteria', 'goals', 'goal_competencies', 'goal_dependencies', 'milestones', 'goal_progress', 'training_plans',
  'training_activities', 'day_plans', 'training_sessions', 'assessments', 'assessment_versions', 'assessment_rubrics',
  'assessment_results', 'assessment_rubric_scores', 'recordings', 'competency_evidence', 'competency_level_changes',
  'learning_resources', 'lessons', 'knowledge_entries', 'knowledge_links', 'flashcards', 'review_schedules', 'review_events',
  'workout_records', 'workout_sets', 'performance_metrics', 'performance_snapshots', 'weekly_reviews', 'pdca_cycles',
  'root_cause_analyses', 'corrective_actions', 'ai_recommendations', 'integration_configs', 'sync_logs', 'notifications',
  'audit_logs', 'metric_definitions', 'exercise_library',
] as const;
