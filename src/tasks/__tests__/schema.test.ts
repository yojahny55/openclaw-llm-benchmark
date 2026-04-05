import { describe, it, expect } from 'vitest';
import { TaskSchema } from '../schema.js';

describe('TaskSchema', () => {
  describe('exact_match tasks', () => {
    it('parses a valid exact_match task', () => {
      const task = TaskSchema.parse({
        name: 'basic-arithmetic',
        category: 'reasoning',
        prompt: 'What is 2+2?',
        scoring_method: 'exact_match',
        expected_output: '4',
      });
      expect(task.scoring_method).toBe('exact_match');
      expect(task.expected_output).toBe('4');
      expect(task.strict).toBe(false); // default
    });

    it('parses exact_match with strict: true', () => {
      const task = TaskSchema.parse({
        name: 'strict-test',
        category: 'reasoning',
        prompt: 'What is 2+2?',
        scoring_method: 'exact_match',
        expected_output: '4',
        strict: true,
      });
      expect(task.strict).toBe(true);
    });

    it('throws ZodError when expected_output is missing', () => {
      expect(() =>
        TaskSchema.parse({
          name: 'no-output',
          category: 'reasoning',
          prompt: 'What is 2+2?',
          scoring_method: 'exact_match',
        })
      ).toThrow();
    });
  });

  describe('contains tasks', () => {
    it('parses a valid contains task', () => {
      const task = TaskSchema.parse({
        name: 'capital-france',
        category: 'general_knowledge',
        prompt: 'What is the capital of France?',
        scoring_method: 'contains',
        expected_output: 'Paris',
      });
      expect(task.scoring_method).toBe('contains');
      expect(task.expected_output).toBe('Paris');
    });
  });

  describe('regex tasks', () => {
    it('parses a valid regex task with expected_pattern', () => {
      const task = TaskSchema.parse({
        name: 'fizzbuzz',
        category: 'coding',
        prompt: 'Write fizzbuzz',
        scoring_method: 'regex',
        expected_pattern: 'function\\s+fizzbuzz',
      });
      expect(task.scoring_method).toBe('regex');
      expect(task.expected_pattern).toBe('function\\s+fizzbuzz');
    });

    it('throws ZodError when expected_pattern is missing', () => {
      expect(() =>
        TaskSchema.parse({
          name: 'no-pattern',
          category: 'coding',
          prompt: 'Write fizzbuzz',
          scoring_method: 'regex',
        })
      ).toThrow();
    });
  });

  describe('constraint_check tasks', () => {
    it('parses a valid constraint_check task', () => {
      const task = TaskSchema.parse({
        name: 'haiku',
        category: 'instruction_following',
        prompt: 'Write a haiku',
        scoring_method: 'constraint_check',
        constraints: [
          { type: 'line_count_min', value: 3 },
          { type: 'word_count_max', value: 20, description: 'Max 20 words' },
        ],
      });
      expect(task.scoring_method).toBe('constraint_check');
      expect(task.constraints).toHaveLength(2);
    });

    it('throws ZodError with empty constraints array', () => {
      expect(() =>
        TaskSchema.parse({
          name: 'empty-constraints',
          category: 'instruction_following',
          prompt: 'Write something',
          scoring_method: 'constraint_check',
          constraints: [],
        })
      ).toThrow();
    });
  });

  describe('optional fields', () => {
    it('parses task with optional system_prompt', () => {
      const task = TaskSchema.parse({
        name: 'with-system',
        category: 'coding',
        prompt: 'Write code',
        scoring_method: 'exact_match',
        expected_output: 'hello',
        system_prompt: 'You are a code generator.',
      });
      expect(task.system_prompt).toBe('You are a code generator.');
    });
  });

  describe('validation errors', () => {
    it('throws ZodError when name is missing', () => {
      expect(() =>
        TaskSchema.parse({
          category: 'reasoning',
          prompt: 'What is 2+2?',
          scoring_method: 'exact_match',
          expected_output: '4',
        })
      ).toThrow();
    });

    it('throws ZodError with invalid scoring_method', () => {
      expect(() =>
        TaskSchema.parse({
          name: 'bad-method',
          category: 'reasoning',
          prompt: 'What is 2+2?',
          scoring_method: 'invalid_method',
          expected_output: '4',
        })
      ).toThrow();
    });

    it('throws ZodError with invalid category', () => {
      expect(() =>
        TaskSchema.parse({
          name: 'bad-category',
          category: 'invalid_category',
          prompt: 'What is 2+2?',
          scoring_method: 'exact_match',
          expected_output: '4',
        })
      ).toThrow();
    });
  });
});
