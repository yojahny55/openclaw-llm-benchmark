import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { loadTasks } from '../loader.js';

describe('Task Loader', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'llm-bench-tasks-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  function writeTask(subdir: string, filename: string, content: string): void {
    const dir = join(tempDir, subdir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, filename), content);
  }

  const validExactMatch = `
name: basic-arithmetic
category: reasoning
prompt: "What is 2+2?"
scoring_method: exact_match
expected_output: "4"
`;

  const validContains = `
name: capital-france
category: general_knowledge
prompt: "What is the capital of France?"
scoring_method: contains
expected_output: "Paris"
`;

  it('loadTasks() returns an array of validated Task objects', () => {
    writeTask('reasoning', 'arithmetic.yaml', validExactMatch);
    const tasks = loadTasks(tempDir);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].name).toBe('basic-arithmetic');
    expect(tasks[0].scoring_method).toBe('exact_match');
  });

  it('loadTasks() discovers YAML files recursively in subdirectories', () => {
    writeTask('reasoning', 'arithmetic.yaml', validExactMatch);
    writeTask('general', 'capital.yaml', validContains);
    const tasks = loadTasks(tempDir);
    expect(tasks).toHaveLength(2);
  });

  it('loadTasks() sorts tasks by category then name', () => {
    writeTask('general', 'capital.yaml', validContains);
    writeTask('reasoning', 'arithmetic.yaml', validExactMatch);
    const tasks = loadTasks(tempDir);
    // general_knowledge < reasoning alphabetically
    expect(tasks[0].category).toBe('general_knowledge');
    expect(tasks[1].category).toBe('reasoning');
  });

  it('loadTasks() throws on invalid YAML task file with filename in error message', () => {
    writeTask('reasoning', 'bad-task.yaml', `
name: bad
category: reasoning
prompt: "test"
scoring_method: invalid_method
`);
    expect(() => loadTasks(tempDir)).toThrow(/bad-task\.yaml/);
  });

  it('loadTasks() handles both .yaml and .yml extensions', () => {
    writeTask('reasoning', 'task1.yaml', validExactMatch);
    writeTask('general', 'task2.yml', validContains);
    const tasks = loadTasks(tempDir);
    expect(tasks).toHaveLength(2);
  });
});
