import { addDays, todayIn } from '@/lib/dates';

/** A realistic account: ~6 weeks of training, assessed and unassessed competencies, a plateau, imports, AI history. */
export function buildFixtures() {
  const tz = 'America/New_York';
  const today = todayIn(tz);
  const iso = (d: string, h = 14) => `${d}T${String(h).padStart(2, '0')}:00:00Z`;
  let n = 0;
  const id = () => { n++; return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`; };
  const u = 'u1';

  const areas = ['Communication', 'Leadership', 'Memory development', 'Reading', 'Physical fitness'].map((name, i) => ({ id: id(), user_id: u, name, slug: ['communication', 'leadership', 'memory', 'reading', 'fitness'][i], color: 'blue', sort_order: i, archived: false }));
  const [comm, lead, mem, read, fit] = areas;
  const mk = (name: string, area: string, cur: number | null, tgt: number, pri: string, parent: string | null = null) => ({
    id: id(), user_id: u, framework_id: null, area_id: area, parent_id: parent, name, description: `${name} capability`, required_skills: ['structure'],
    current_level: cur, target_level: tgt, priority: pri, last_assessed_at: cur ? iso(addDays(today, -20)) : null,
    next_assessment_due: cur ? addDays(today, -2) : null, assessment_interval_days: 30, archived: false,
  });
  const cSpeak = mk('Impromptu speaking', comm!.id, 2, 4, 'high');
  const cStruct = mk('Speech structure', comm!.id, null, 4, 'high', cSpeak.id);
  const cLead = mk('Executive presence', lead!.id, 3, 4, 'medium');
  const cMem = mk('Working memory', mem!.id, 2, 3, 'medium');
  const cRead = mk('Reading', read!.id, null, 3, 'low');
  const competencies = [cSpeak, cStruct, cLead, cMem, cRead];

  const criteria = [
    { id: id(), user_id: u, competency_id: cSpeak.id, level: 3, description: 'Two-minute structured answer without notes', evidence_required: 'Two benchmarks ≥ 70', sort_order: 0 },
    { id: id(), user_id: u, competency_id: cSpeak.id, level: 2, description: 'Structured answer with prompting', evidence_required: null, sort_order: 0 },
  ];
  const evidence = [{ id: id(), user_id: u, competency_id: cSpeak.id, criterion_id: criteria[1]!.id, kind: 'observation', title: 'Toastmasters table topic', description: 'Clear point and close', assessment_result_id: null, url: null, source: 'manual', observed_at: iso(addDays(today, -21)) }];
  const levelChanges = [{ id: id(), user_id: u, competency_id: cSpeak.id, from_level: null, to_level: 2, rationale: 'Level 2 criterion evidenced at club meeting', evidence_ids: [evidence[0]!.id], created_at: iso(addDays(today, -20)) }];

  const goals = [
    { id: id(), user_id: u, parent_id: null, area_id: null, horizon: 'vision', title: 'Lead a multi-site operation with executive clarity', description: null, success_criteria: null, unit: null, baseline_value: null, target_value: null, current_value: null, start_date: addDays(today, -60), target_date: null, manual_status: null, completed_at: null, sort_order: 0 },
    { id: id(), user_id: u, parent_id: null, area_id: comm!.id, horizon: 'ninety_day', title: 'Raise impromptu benchmark to 75', description: null, success_criteria: 'Two consecutive benchmarks at 75+', unit: 'pts', baseline_value: 55, target_value: 75, current_value: 62, start_date: addDays(today, -45), target_date: addDays(today, 45), manual_status: null, completed_at: null, sort_order: 1 },
    { id: id(), user_id: u, parent_id: null, area_id: mem!.id, horizon: 'quarterly', title: 'Digit span 9 forward', description: null, success_criteria: null, unit: 'digits', baseline_value: 6, target_value: 9, current_value: 6, start_date: addDays(today, -60), target_date: addDays(today, 30), manual_status: null, completed_at: null, sort_order: 2 },
    { id: id(), user_id: u, parent_id: null, area_id: read!.id, horizon: 'monthly', title: 'Finish two leadership books', description: null, success_criteria: null, unit: null, baseline_value: null, target_value: null, current_value: null, start_date: addDays(today, -20), target_date: addDays(today, 10), manual_status: null, completed_at: null, sort_order: 3 },
  ];
  const milestones = [
    { id: id(), user_id: u, goal_id: goals[1]!.id, title: '30-day checkpoint', day_offset: 30, due_date: addDays(today, -15), target_value: null, completed_at: iso(addDays(today, -15)) },
    { id: id(), user_id: u, goal_id: goals[1]!.id, title: '60-day checkpoint', day_offset: 60, due_date: addDays(today, 15), target_value: null, completed_at: null },
    { id: id(), user_id: u, goal_id: goals[3]!.id, title: 'Book one', day_offset: null, due_date: addDays(today, -3), target_value: null, completed_at: null },
    { id: id(), user_id: u, goal_id: goals[3]!.id, title: 'Book two', day_offset: null, due_date: addDays(today, 5), target_value: null, completed_at: null },
  ];

  const act = (title: string, area: string, comp: string | null, mins: number, rec: string, days: number[], essential = false, kind = 'practice') => ({
    id: id(), user_id: u, plan_id: null, area_id: area, competency_id: comp, goal_id: comp === cSpeak.id ? goals[1]!.id : null, depends_on_activity_id: null, title, description: null,
    kind, recurrence: rec, recurrence_days: days, one_time_date: null, planned_minutes: mins, priority: essential ? 'high' : 'medium', is_essential: essential,
    minimum_minutes: essential ? 10 : null, preferred_start: null, window_start: null, window_end: null, weekly_target_sessions: rec === 'weekdays' ? 5 : 2, active: true, sort_order: 0,
    created_at: iso(addDays(today, -60)),
  });
  const activities = [
    act('Impromptu speaking drill', comm!.id, cSpeak.id, 20, 'weekdays', [], true),
    act('Executive briefing practice', lead!.id, cLead.id, 25, 'weekly', [2, 4]),
    act('Memory training', mem!.id, cMem.id, 15, 'weekdays', []),
    act('Leadership reading', read!.id, cRead.id, 30, 'weekly', [1, 3, 5], false, 'reading'),
    act('Strength session', fit!.id, null, 45, 'weekly', [1, 4], false, 'workout'),
  ];

  const sessions: Record<string, unknown>[] = [];
  const statuses = ['completed', 'completed', 'completed', 'partial', 'skipped', 'completed', 'planned'];
  for (let d = -42; d <= 6; d++) {
    const date = addDays(today, d);
    activities.forEach((a, i) => {
      const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
      const due = a.recurrence === 'weekdays' ? dow >= 1 && dow <= 5 : a.recurrence_days.includes(dow);
      if (!due) return;
      const st = d >= 0 ? 'planned' : statuses[(Math.abs(d) + i) % statuses.length]!;
      sessions.push({ id: id(), user_id: u, activity_id: a.id, area_id: a.area_id, competency_id: a.competency_id, title: a.title, scheduled_date: date, scheduled_start: null, sort_order: i,
        planned_minutes: a.planned_minutes, actual_minutes: st === 'completed' ? a.planned_minutes : st === 'partial' ? Math.round(a.planned_minutes / 2) : null,
        status: st, started_at: null, completed_at: null, quality: st === 'completed' ? 4 : null, difficulty: 3, focus: 3, notes: null, evidence_url: null, rescheduled_to: null, rescheduled_from: null, source: 'manual' });
    });
  }
  sessions.push({ id: id(), user_id: u, activity_id: null, area_id: comm!.id, competency_id: cSpeak.id, title: 'Verbal Edge practice (3 attempts)', scheduled_date: addDays(today, -2), scheduled_start: null, sort_order: 99, planned_minutes: null, actual_minutes: null, status: 'completed', started_at: null, completed_at: null, quality: null, difficulty: null, focus: null, notes: null, evidence_url: null, rescheduled_to: null, rescheduled_from: null, source: 'verbal_edge' });
  const dayPlans = [{ id: id(), user_id: u, date: addDays(today, -6), mode: 'recovery', energy: 2, available_minutes: 20, notes: null }, { id: id(), user_id: u, date: today, mode: 'standard', energy: 4, available_minutes: 60, notes: null }];

  const aImp = { id: id(), user_id: u, competency_id: cSpeak.id, area_id: comm!.id, name: 'Two-minute impromptu speech', kind: 'recurring', scoring_method: 'rubric', unit: null, recurrence_days: 14, active: true };
  const aDigit = { id: id(), user_id: u, competency_id: cMem.id, area_id: mem!.id, name: 'Digit span', kind: 'baseline', scoring_method: 'percent', unit: null, recurrence_days: 30, active: true };
  const aFill = { id: id(), user_id: u, competency_id: cSpeak.id, area_id: comm!.id, name: 'Fillers per minute', kind: 'recurring', scoring_method: 'raw_lower_better', unit: 'per min', recurrence_days: 14, active: true };
  const aVe = { id: id(), user_id: u, competency_id: cSpeak.id, area_id: comm!.id, name: 'Verbal Edge: spoken scenarios', kind: 'custom', scoring_method: 'percent', unit: null, recurrence_days: null, active: true };
  const assessments = [aImp, aDigit, aFill, aVe];
  const ver = (a: { id: string }, v: number, diff: number, m: string) => ({ id: id(), user_id: u, assessment_id: a.id, version: v, methodology: m, instructions: null, difficulty: diff, time_limit_seconds: 120, max_score: null, created_at: iso(addDays(today, -70)) });
  const vImp = ver(aImp, 1, 3, 'Unseen prompt, 30 s prep, 2 min, rubric.');
  const vDigit = ver(aDigit, 1, 3, 'Forward span, two trials.');
  const vFill = ver(aFill, 1, 3, 'Counted from recording.');
  const vVe = ver(aVe, 1, 2, 'Verbal Edge on-device rubric r3, level 1. [ve:r3:t1]');
  const versions = [vImp, vDigit, vFill, vVe];
  const rubrics = ['Structure', 'Main point', 'Support', 'Close', 'Delivery'].map((c, i) => ({ id: id(), user_id: u, version_id: vImp.id, criterion: c, description: null, weight: 1, max_points: 4, sort_order: i }));
  const res = (a: { id: string }, v: { id: string }, score: number | null, raw: number | null, daysAgo: number, purpose = 'benchmark', source = 'manual', evaluator = 'self') => ({
    id: id(), user_id: u, assessment_id: a.id, version_id: v.id, purpose, evaluator, evaluator_name: null, testing_conditions: 'Standard', raw_results: { retry: daysAgo % 2 === 0 },
    raw_score: raw, score_pct: score, duration_seconds: 120, confidence: 'medium', limitations: source === 'verbal_edge' ? 'Rubric matches words.' : null, feedback: 'Point came late', recommendations: null,
    taken_at: iso(addDays(today, -daysAgo)), source, external_id: source === 'manual' ? null : `x:${daysAgo}`,
  });
  const results = [
    res(aImp, vImp, 55, 11, 60), res(aImp, vImp, 61, 12, 40), res(aImp, vImp, 63, 13, 28), res(aImp, vImp, 60, 12, 16), res(aImp, vImp, 62, 12, 4),
    res(aImp, vImp, 70, 14, 10, 'practice'),
    res(aDigit, vDigit, 50, 50, 50), res(aDigit, vDigit, 58, 58, 20),
    res(aFill, vFill, null, 7.5, 30), res(aFill, vFill, null, 5.2, 5),
    res(aVe, vVe, 64, 64, 3, 'practice', 'verbal_edge', 'import'), res(aVe, vVe, 78, 78, 2, 'practice', 'verbal_edge', 'import'),
  ];
  const reviewEvents = Array.from({ length: 24 }, (_, i) => ({ id: id(), user_id: u, item_type: 'flashcard', item_id: id(), grade: i % 5 === 0 ? 2 : 4, days_since_last: 2, reviewed_at: iso(addDays(today, -(i % 20))) }));
  const actions = [
    { id: id(), user_id: u, kind: 'corrective', competency_id: cSpeak.id, rca_id: null, pdca_id: null, performance_gap: 'Structure score flat for 6 weeks', observed_problem: 'Point arrives late', root_cause: 'I start with background', action: 'Lead with the point in every drill', responsible: 'Me', due_date: addDays(today, -1), verification_criteria: 'Structure ≥ 3 on next two benchmarks', status: 'open', effectiveness_review: null, created_at: iso(addDays(today, -10)) },
    { id: id(), user_id: u, kind: 'preventive', competency_id: null, rca_id: null, pdca_id: null, performance_gap: 'Missed sessions on travel days', observed_problem: null, root_cause: null, action: 'Minimum viable day on travel', responsible: 'Me', due_date: null, verification_criteria: null, status: 'done', effectiveness_review: null, created_at: iso(addDays(today, -20)) },
  ];
  const aiRecs = [
    { id: id(), user_id: u, kind: 'daily_briefing', provider: 'anthropic', model: 'claude-sonnet-5-5', prompt_version: 'coach-2026-11-27', input_manifest: {}, status: 'proposed', requires_approval: false, tokens_in: 3200, tokens_out: 400, error: null, created_at: iso(today, 12), decided_at: null,
      output: { summary: 'Adherence is solid, but impromptu benchmarks have been flat for a month.', insights: [{ title: 'Impromptu plateau', detail: 'Last four benchmarks within 3 points.', severity: 'attention', citations: [{ table: 'assessments', id: aImp.id }] }], reflection_questions: ['What do you do in the first 10 seconds?'], data_gaps: [] },
      cited_records: [{ table: 'assessments', id: aImp.id, label: aImp.name }] },
    { id: id(), user_id: u, kind: 'plan_adjustment', provider: 'anthropic', model: 'claude-sonnet-5-5', prompt_version: 'coach-2026-11-27', input_manifest: {}, status: 'proposed', requires_approval: true, tokens_in: 3000, tokens_out: 300, error: null, created_at: iso(today, 11), decided_at: null,
      output: { summary: 'Swap volume for targeted structure work.', changes: [{ type: 'reduce_minutes', activity_id: activities[0]!.id, minutes: 15, rationale: 'Volume has not moved the benchmark', citations: [{ table: 'assessments', id: aImp.id }] }, { type: 'add_activity', title: 'Point-first drill', minutes: 10, days: [1, 3], rationale: 'Targets the structure criterion directly', citations: [{ table: 'competencies', id: cSpeak.id }] }] },
      cited_records: [{ table: 'assessments', id: aImp.id, label: aImp.name }, { table: 'competencies', id: cSpeak.id, label: cSpeak.name }] },
    { id: id(), user_id: u, kind: 'weekly_report', provider: 'anthropic', model: 'claude-sonnet-5-5', prompt_version: 'coach-2026-11-27', input_manifest: {}, status: 'rejected_validation', requires_approval: false, tokens_in: 3000, tokens_out: 500, error: 'Unknown record goals/123', created_at: iso(addDays(today, -1)), decided_at: null, output: null, cited_records: [] },
  ];
  const integration_configs = [{ id: id(), user_id: u, provider: 'verbal_edge', status: 'configured', mode: 'file_import', settings: {}, last_synced_at: iso(addDays(today, -2)) }];
  const sync_logs = [{ id: id(), user_id: u, integration_id: integration_configs[0]!.id, started_at: iso(addDays(today, -2)), finished_at: iso(addDays(today, -2)), status: 'partial', records_seen: 40, records_created: 31, records_duplicate: 0, records_rejected: 1, error: null }];

  return {
    today,
    tables: {
      profiles: [{ id: u, display_name: 'Arnold', vision: 'Lead with clarity', timezone: tz, daily_minutes: 60, weekly_minutes: 300, learning_methods: [], existing_apps: ['Verbal Edge'], onboarded_at: iso(addDays(today, -60)) }],
      user_preferences: [{ user_id: u, theme: 'system', week_starts_on: 1, ai_enabled: true, ai_provider: null, ai_allow_sensitive: false, ai_allow_recordings: false, ai_daily_request_limit: 20, ai_monthly_token_budget: 400000, ai_tone: 'direct', notifications: { daily_training: true }, daily_reminder_time: '07:30:00', quiet_hours_start: '21:30:00', quiet_hours_end: '06:30:00', recording_retention_days: null, ai_output_retention_days: 365, index_weights: { adherence: 1, assessment: 1, retention: 1, goals: 1 } }],
      development_areas: areas, competencies, competency_criteria: criteria, competency_evidence: evidence, competency_level_changes: levelChanges,
      competency_prerequisites: [{ competency_id: cLead.id, prerequisite_id: cSpeak.id, min_level: 3 }],
      goals, milestones, goal_competencies: [{ goal_id: goals[1]!.id, competency_id: cSpeak.id }], goal_dependencies: [],
      training_activities: activities, training_sessions: sessions, day_plans: dayPlans,
      assessments, assessment_versions: versions, assessment_rubrics: rubrics, assessment_results: results,
      review_events: reviewEvents, corrective_actions: actions, ai_recommendations: aiRecs, integration_configs, sync_logs,
      learning_resources: [{ id: id(), title: 'ASCM CSCP', kind: 'certification', status: 'active', progression_stage: 2, certification_deadline: null, created_at: iso(addDays(today, -30)) }],
      root_cause_analyses: [{ id: id(), problem: 'Flat structure scores', whys: [{ why: 'Point comes late' }, { why: 'I narrate context first' }], root_cause: null, competency_id: cSpeak.id, created_at: iso(addDays(today, -9)) }],
      pdca_cycles: [{ id: id(), title: 'Point-first speaking', plan: 'Lead with the answer for two weeks', do_notes: null, check_notes: null, act_notes: null, stage: 'do', created_at: iso(addDays(today, -8)) }],
      weekly_reviews: [{ id: id(), kind: 'weekly', period_start: addDays(today, -7), wins: 'Five days trained', gaps: null, lessons: null, next_focus: 'Structure', metrics: { adherence_7d: 80, gap: 4, goals_on_track: 50 } }],
    } as Record<string, Record<string, unknown>[]>,
    ids: { competency: cSpeak.id, assessment: aImp.id },
  };
}
