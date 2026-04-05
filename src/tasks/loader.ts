import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import YAML from 'yaml';
import { TaskSchema, type Task } from './schema.js';

const VALID_SUBDIRS = new Set(['reasoning', 'coding', 'instruction', 'general']);
const DEFAULT_TASKS_DIR = resolve(process.cwd(), 'tasks', 'definitions');

/**
 * Recursively find all .yaml and .yml files in the given directory.
 * Only descends into known category subdirectories to prevent path traversal.
 */
function findYamlFiles(dir: string, isRoot: boolean = true): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      // At root level, only descend into known category subdirectories
      if (isRoot && !VALID_SUBDIRS.has(entry.name)) {
        continue;
      }
      files.push(...findYamlFiles(fullPath, false));
    } else if (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Load and validate all task YAML files from the tasks directory.
 * Returns validated Task objects sorted by category then name.
 *
 * @param tasksDir - Optional override for the tasks directory (useful for testing)
 */
export function loadTasks(tasksDir?: string): Task[] {
  const dir = tasksDir ?? DEFAULT_TASKS_DIR;
  const yamlFiles = findYamlFiles(dir);
  const tasks: Task[] = [];

  for (const file of yamlFiles) {
    const raw = readFileSync(file, 'utf-8');
    const parsed = YAML.parse(raw);

    try {
      const task = TaskSchema.parse(parsed);
      tasks.push(task);
    } catch (error) {
      // Extract filename for a clearer error message
      const filename = file.split('/').pop() ?? file;
      throw new Error(
        `Invalid task file "${filename}": ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  return tasks.sort((a, b) =>
    a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
  );
}
