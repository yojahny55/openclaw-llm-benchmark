import type { Task } from './schema.js';

const CATEGORIES = new Set(['reasoning', 'coding', 'instruction_following', 'general_knowledge']);

function normalizeCategory(input: string): string {
  return input.toLowerCase().replace(/-/g, '_');
}

export function filterTasks(tasks: Task[], filters: string[]): Task[] {
  if (filters.length === 0) return tasks;

  const normalizedFilters = filters.map(f => f.toLowerCase());

  return tasks.filter(task => {
    return normalizedFilters.some(filter => {
      // Category match (normalize hyphens to underscores)
      const normalizedFilter = normalizeCategory(filter);
      if (CATEGORIES.has(normalizedFilter) && task.category === normalizedFilter) {
        return true;
      }
      // Exact task name match (case-insensitive)
      return task.name.toLowerCase() === filter;
    });
  });
}

export function getAvailableFilters(tasks: Task[]): { names: string[]; categories: string[] } {
  const names = [...new Set(tasks.map(t => t.name))].sort();
  const categories = [...new Set(tasks.map(t => t.category))].sort();
  return { names, categories };
}
