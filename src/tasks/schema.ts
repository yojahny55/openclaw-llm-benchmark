import { z } from 'zod';

const BaseTaskSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['reasoning', 'coding', 'instruction_following', 'general_knowledge']),
  prompt: z.string().min(1),
  system_prompt: z.string().optional(),
  judge_rubric: z.string().optional(),
});

const ExactMatchTask = BaseTaskSchema.extend({
  scoring_method: z.literal('exact_match'),
  expected_output: z.string().min(1),
  strict: z.boolean().default(false),
});

const ContainsTask = BaseTaskSchema.extend({
  scoring_method: z.literal('contains'),
  expected_output: z.string().min(1),
});

const RegexTask = BaseTaskSchema.extend({
  scoring_method: z.literal('regex'),
  expected_pattern: z.string().min(1),
});

const ConstraintRuleSchema = z.object({
  type: z.enum(['word_count_min', 'word_count_max', 'contains_text', 'format_regex', 'line_count_min', 'line_count_max']),
  value: z.union([z.string(), z.number()]),
  description: z.string().optional(),
});

const ConstraintCheckTask = BaseTaskSchema.extend({
  scoring_method: z.literal('constraint_check'),
  constraints: z.array(ConstraintRuleSchema).min(1),
});

export const TaskSchema = z.discriminatedUnion('scoring_method', [
  ExactMatchTask,
  ContainsTask,
  RegexTask,
  ConstraintCheckTask,
]);

export type Task = z.infer<typeof TaskSchema>;
export type ConstraintRule = z.infer<typeof ConstraintRuleSchema>;
