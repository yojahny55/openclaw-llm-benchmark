import { describe, it, expect } from 'vitest';
import { resolveRubric, DEFAULT_RUBRICS } from '../rubrics.js';

describe('DEFAULT_RUBRICS', () => {
  const CATEGORIES = ['reasoning', 'coding', 'instruction_following', 'general_knowledge'] as const;

  it('has entries for all 4 categories', () => {
    for (const cat of CATEGORIES) {
      expect(DEFAULT_RUBRICS[cat]).toBeDefined();
      expect(typeof DEFAULT_RUBRICS[cat]).toBe('string');
    }
  });

  it.each(CATEGORIES)('"%s" rubric contains Score 1:, Score 3:, Score 5: anchors', (category) => {
    const rubric = DEFAULT_RUBRICS[category];
    expect(rubric).toContain('Score 1:');
    expect(rubric).toContain('Score 3:');
    expect(rubric).toContain('Score 5:');
  });
});

describe('resolveRubric', () => {
  it('returns task-level rubric when provided', () => {
    const result = resolveRubric('coding', 'custom rubric');
    expect(result).toEqual({ text: 'custom rubric', source: 'task' });
  });

  it('returns category default when rubric is undefined', () => {
    const result = resolveRubric('coding', undefined);
    expect(result).toEqual({ text: DEFAULT_RUBRICS.coding, source: 'category-default' });
  });

  it('returns category default for each known category', () => {
    for (const cat of ['reasoning', 'coding', 'instruction_following', 'general_knowledge']) {
      const result = resolveRubric(cat, undefined);
      expect(result.text).toBe(DEFAULT_RUBRICS[cat]);
      expect(result.source).toBe('category-default');
    }
  });

  it('returns a generic fallback rubric for unknown category', () => {
    const result = resolveRubric('unknown_category', undefined);
    expect(result.text).toBeDefined();
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.source).toBe('category-default');
    // Should contain score anchors even in fallback
    expect(result.text).toContain('Score 1:');
    expect(result.text).toContain('Score 3:');
    expect(result.text).toContain('Score 5:');
  });
});
