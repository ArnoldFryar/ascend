/**
 * Standard exercise library. Benchmarks are fixed formats so results stay comparable across time.
 * Seeded into public.exercise_library by scripts/gen-seed.mts.
 */

export interface ExerciseSpec {
  module: 'communication' | 'cognitive' | 'learning' | 'physical' | 'leadership';
  key: string;
  name: string;
  description: string;
  instructions: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  durationSeconds?: number;
  config?: Record<string, unknown>;
}

const COMM_RUBRIC = ['Structure', 'Clarity of main point', 'Support', 'Close and next step', 'Delivery (pace, fillers, pauses)'];

export const EXERCISES: ExerciseSpec[] = [
  {
    module: 'communication', key: 'comm.impromptu-2min', name: 'Two-minute impromptu speech',
    description: 'Benchmark. Random prompt, 30 seconds of preparation, two minutes speaking.',
    instructions: 'Draw a prompt you have not seen. Prepare for 30 seconds without notes. Speak for two minutes. Record it.',
    difficulty: 3, durationSeconds: 120, config: { prepSeconds: 30, rubric: COMM_RUBRIC },
  },
  {
    module: 'communication', key: 'comm.exec-briefing-3min', name: 'Three-minute executive briefing',
    description: 'Benchmark. Brief a senior leader on a situation, recommendation, and ask.',
    instructions: 'Use a real or provided situation. Two minutes to prepare. Lead with the recommendation, support it, close with the decision you need.',
    difficulty: 4, durationSeconds: 180, config: { prepSeconds: 120, rubric: COMM_RUBRIC },
  },
  {
    module: 'communication', key: 'comm.persuasive', name: 'Persuasive presentation',
    description: 'Benchmark. Five-minute case for a change, with an objection handled.',
    instructions: 'State the change, the cost of not changing, the evidence, and the ask. Address one likely objection.',
    difficulty: 4, durationSeconds: 300, config: { rubric: [...COMM_RUBRIC, 'Objection handling'] },
  },
  {
    module: 'communication', key: 'comm.behavioral-interview', name: 'Behavioral interview response',
    description: 'Benchmark. Answer a behavioral question in under two minutes using situation, action, result.',
    instructions: 'Answer a behavioral question you have not rehearsed. Quantify the result.',
    difficulty: 3, durationSeconds: 120, config: { rubric: ['Situation', 'Action', 'Result', 'Conciseness', 'Delivery'] },
  },
  {
    module: 'communication', key: 'comm.leadership-scenario', name: 'Leadership communication scenario',
    description: 'Benchmark. Communicate a difficult change to a team.',
    instructions: 'Explain what is changing, why, what it means for them, and what happens next. Invite one question.',
    difficulty: 4, durationSeconds: 180, config: { rubric: COMM_RUBRIC },
  },
  {
    module: 'communication', key: 'comm.storytelling', name: 'Storytelling exercise',
    description: 'Benchmark. Tell a two-minute story with a clear point.',
    instructions: 'Context, tension, turning point, lesson. End on the point.',
    difficulty: 3, durationSeconds: 120, config: { rubric: ['Arc', 'Specific detail', 'Point', 'Pacing', 'Delivery'] },
  },
  {
    module: 'communication', key: 'comm.difficult-conversation', name: 'Difficult conversation simulation',
    description: 'Benchmark. Open a performance or conflict conversation.',
    instructions: 'State the observation without judgment, its impact, and invite their view. Close with an agreed next step.',
    difficulty: 5, durationSeconds: 180, config: { rubric: ['Observation not judgment', 'Impact', 'Listening', 'Agreement', 'Composure'] },
  },
  {
    module: 'leadership', key: 'lead.briefing-recall', name: 'Briefing recall',
    description: 'Read a short operations briefing, then recall the key facts after a delay.',
    instructions: 'Read for 90 seconds. Wait the stated delay. Write every fact you recall: numbers, owners, deadlines.',
    difficulty: 3, config: { readSeconds: 90, delays: ['immediate', '30min', '24h'] },
  },
  {
    module: 'leadership', key: 'lead.names-responsibilities', name: 'Names and responsibilities',
    description: 'Learn a roster of names, roles, and one fact each; recall later.',
    instructions: 'Study the roster for two minutes. Recall immediately and again the next day.',
    difficulty: 3, config: { rosterSize: 8 },
  },
  {
    module: 'leadership', key: 'lead.prioritization', name: 'Competing priorities',
    description: 'Rank competing requests under a time limit and justify the top three.',
    instructions: 'You have three minutes. Rank the requests, then state why the top three come first.',
    difficulty: 4, durationSeconds: 180,
  },
];
