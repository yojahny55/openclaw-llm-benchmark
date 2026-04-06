import { describe, it, expect } from 'vitest';
import { buildJudgeSystemPrompt, buildJudgeUserMessage } from '../prompt.js';

describe('buildJudgeSystemPrompt', () => {
  const rubric = 'Evaluate code quality.\nScore 1: Bad\nScore 3: OK\nScore 5: Great';

  it('includes the rubric text in output', () => {
    const prompt = buildJudgeSystemPrompt(rubric);
    expect(prompt).toContain(rubric);
  });

  it('includes Score 1:, Score 3:, Score 5: anchors in scoring instructions', () => {
    const prompt = buildJudgeSystemPrompt(rubric);
    // The system prompt should have its own scoring instructions section
    expect(prompt).toContain('Score 1:');
    expect(prompt).toContain('Score 3:');
    expect(prompt).toContain('Score 5:');
  });

  it('includes JSON output format instruction', () => {
    const prompt = buildJudgeSystemPrompt(rubric);
    expect(prompt).toContain('JSON');
  });
});

describe('buildJudgeUserMessage', () => {
  it('includes the task prompt and model response', () => {
    const message = buildJudgeUserMessage('Write hello world', 'print("hello world")');
    expect(message).toContain('Write hello world');
    expect(message).toContain('print("hello world")');
  });

  it('truncates responses longer than 4000 chars and appends [...truncated]', () => {
    const longResponse = 'x'.repeat(5000);
    const message = buildJudgeUserMessage('task', longResponse);
    expect(message).toContain('[...truncated]');
    // Should not contain the full 5000 char response
    expect(message).not.toContain(longResponse);
  });

  it('does not truncate responses under 4000 chars', () => {
    const shortResponse = 'x'.repeat(3000);
    const message = buildJudgeUserMessage('task', shortResponse);
    expect(message).toContain(shortResponse);
    expect(message).not.toContain('[...truncated]');
  });
});
