# Technology Stack

**Project:** LLM Benchmark CLI v1.1 (LLM-as-Judge & Documentation)
**Researched:** 2026-04-05
**Scope:** Stack additions for LLM-as-judge scoring and README/docs. Existing stack is validated and NOT re-researched.

## Executive Summary

**No new dependencies needed.** The existing stack already contains everything required for LLM-as-judge scoring and documentation. The openai SDK (^6.33.0) has native Zod 4 structured output support via `zodResponseFormat`. Prompt templating is trivially handled with TypeScript template literals -- no templating library warranted for rubric prompts. Documentation is a manual writing task with no tooling requirement.

## What the Existing Stack Already Provides

### LLM-as-Judge Scoring

| Existing Technology | How It Serves v1.1 | Notes |
|---------------------|---------------------|-------|
| openai SDK ^6.33.0 | Judge LLM API calls via OpenClaw; `zodResponseFormat` for structured judge output | Zod 4 support fixed in v6.7.0; project already on ^6.33.0 |
| Zod ^4.3.6 | Define judge response schema (score, reasoning, pass/fail) | Avoid discriminated unions in judge schema -- see Pitfalls |
| OpenClawProvider | Reuse same provider for judge calls; just pass a different model ID | No new provider code needed |
| better-sqlite3 + Drizzle | Store judge scores alongside deterministic scores | Add columns or a new table for judge results |
| chalk + cli-table3 | Dual score display in comparison tables | Extend existing table rendering |
| yaml ^2.8.3 | Could store judge rubric config in existing YAML format | Optional: rubrics could also be hardcoded per task |

### Documentation

| Need | Solution | Why No New Tool |
|------|----------|-----------------|
| README.md | Write manually | 15 tasks, 4 commands -- small enough to document by hand |
| Usage examples | Write manually | CLI help text (`--help`) already exists via Commander.js |
| Task format docs | Write manually | YAML schema is already defined in Zod; document the schema |

## New Stack Additions

**None.** Zero new production or dev dependencies.

## Key Integration: Structured Judge Output with openai SDK

The critical integration point is getting structured JSON from the judge LLM. The openai SDK provides this natively.

### How It Works

The openai SDK's `client.beta.chat.completions.parse()` method accepts a `response_format` parameter built from a Zod schema via `zodResponseFormat()`. This forces the LLM to return JSON matching the schema, with automatic parsing and type safety.

```typescript
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';

// Judge response schema -- simple object, NO discriminated unions
const JudgeResponseSchema = z.object({
  score: z.number().int().min(0).max(5),
  reasoning: z.string(),
  pass: z.boolean(),
});

type JudgeResponse = z.infer<typeof JudgeResponseSchema>;

// Usage with existing OpenAI client
const completion = await client.beta.chat.completions.parse({
  model: judgeModelId,
  messages: [
    { role: 'system', content: judgeSystemPrompt },
    { role: 'user', content: judgeUserPrompt },
  ],
  response_format: zodResponseFormat(JudgeResponseSchema, 'judge_evaluation'),
  temperature: 0,
});

const judgeResult: JudgeResponse = completion.choices[0].message.parsed;
```

**Confidence:** HIGH -- openai SDK ^6.33.0 with Zod 4 structured outputs is verified working (Zod 4 support added in v6.7.0, union issue only affects discriminated unions which we avoid).

### Fallback: Manual JSON Parsing

Not all OpenClaw-proxied models support structured output (`response_format`). If a judge model does not support it, the fallback is:

1. Instruct the judge via prompt to return JSON
2. Parse response with `JSON.parse()`
3. Validate with `JudgeResponseSchema.parse()`

This is a runtime concern, not a stack concern. Both paths use existing dependencies.

### Why NOT Use a Templating Library

Judge rubric prompts are structured but not complex enough to warrant a dependency like Handlebars, Mustache, or Nunjucks. The prompts need:

1. Task prompt injection
2. Model response injection
3. Category-specific rubric criteria
4. Scoring scale description

TypeScript template literals handle this cleanly:

```typescript
function buildJudgePrompt(task: Task, modelResponse: string, rubric: string): string {
  return `You are evaluating an LLM response to a benchmark task.

## Task
${task.prompt}

## Model Response
${modelResponse}

## Evaluation Rubric
${rubric}

Score the response from 0-5 based on the rubric above.`;
}
```

A templating library adds a dependency for zero benefit here. The prompts are internal (not user-editable templates), the variable count is small, and TypeScript gives you type checking on the interpolated values.

## Critical Pitfall: Zod 4 Discriminated Unions in Structured Output

**Status:** Open issue as of March 2026 (openai/openai-node#1709)

Zod 4.1.13+ generates `oneOf` (instead of `anyOf`) for discriminated unions in JSON Schema output. The OpenAI API rejects `oneOf` in strict mode structured outputs.

**Impact on this project:** The judge response schema MUST be a simple `z.object()`, not a `z.discriminatedUnion()`. This is not a limitation -- the judge always returns the same shape (score + reasoning + pass).

**The existing task schema uses `z.discriminatedUnion`** for different scoring methods, but that schema is not sent to the API as a response format -- it is only used locally for YAML validation. No issue there.

## Prompt Templating Strategy: Rubric-Per-Category

Based on LLM-as-judge best practices (Confident AI, Monte Carlo Data, Evidently AI guides), the recommended approach:

| Practice | Implementation | Rationale |
|----------|---------------|-----------|
| Category-specific rubrics | One rubric string per category (reasoning, coding, instruction_following, general_knowledge) | Different categories need different evaluation criteria |
| Integer scoring scale (0-5) | Matches existing `ScoringResult.score` range | Consistent with deterministic scores; categorical integers outperform floats for LLM judges |
| Chain-of-thought reasoning | Require `reasoning` field in judge schema | Forces judge to explain before scoring; improves consistency |
| Reference-guided judging | Include task's expected output/pattern in judge prompt when available | Gives judge a ground truth anchor; reduces hallucinated scores |
| Temperature 0 | Set in judge API call | Maximizes reproducibility across runs |

## Configuration Extension

The existing `ConfigSchema` needs a small extension for judge settings. No new library needed:

```typescript
// Extend existing ConfigSchema
const ConfigSchema = z.object({
  // ... existing fields ...
  judge: z.object({
    model: z.string().min(1),           // default judge model ID
    temperature: z.number().default(0), // always 0 for reproducibility
    max_tokens: z.number().default(1024),
  }).optional(),  // optional = backward compatible with existing configs
});
```

CLI override via `--judge <model-id>` flag on the `run` command.

## What NOT to Add

| Temptation | Why Avoid |
|------------|-----------|
| Handlebars/Mustache/Nunjucks | Template literals suffice for 4-5 prompt variables; adds dependency for no benefit |
| LangChain / LlamaIndex | Massive frameworks for what is a single structured API call; project already has openai SDK |
| TypeDoc / API doc generator | Project is a CLI tool, not a library; README + `--help` is the right docs surface |
| Markdown generator library | README is a one-time write, not generated from code |
| Prompt management library (PromptLayer, etc.) | Over-engineering for ~4 rubric templates stored as constants |
| Separate judge scoring database | Extend existing tables; same SQLite database, same Drizzle schema |
| JSON Schema library | openai SDK + Zod handle schema conversion internally |

## Database Schema Extension

No new database dependency. Extend existing Drizzle schema:

| Approach | Recommendation |
|----------|---------------|
| New `judge_results` table | YES -- separate from deterministic results for clean queries |
| Add columns to existing results table | NO -- mixing deterministic and judge data complicates queries |
| Store judge reasoning | YES -- in a `reasoning` text column; valuable for debugging judge behavior |
| Store judge model ID | YES -- track which model judged each response |

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Structured output | openai SDK `zodResponseFormat` | Manual JSON.parse + Zod validate | Duplicates what SDK does natively; loses retry-on-parse-failure |
| Structured output | openai SDK `zodResponseFormat` | `response_format: { type: 'json_object' }` | No schema enforcement; requires prompt-level JSON instruction |
| Prompt templating | Template literals | Handlebars | Dependency for zero benefit at this scale |
| Prompt templating | Template literals | Dedicated prompt file format | Over-engineering; prompts are code, not user content |
| Documentation | Manual README | TypeDoc | TypeDoc generates API docs; users need usage docs |
| Documentation | Manual README | Docusaurus/VitePress | Documentation site for a CLI with 4 commands is absurd |
| Judge orchestration | Direct openai SDK calls | LangChain evaluation | 1000x more dependency surface for a single structured call |

## Installation Changes

```bash
# No changes needed. Zero new dependencies.
# Existing openai SDK + Zod already provide structured output support.
```

## Version Compatibility Matrix

| Package | Current Version | v1.1 Requirement | Status |
|---------|----------------|-------------------|--------|
| openai | ^6.33.0 | >= 6.7.0 (Zod 4 structured output) | SATISFIED |
| zod | ^4.3.6 | Any Zod 4.x (avoid discriminated unions in API schemas) | SATISFIED with caveat |
| better-sqlite3 | ^12.8.0 | No change | SATISFIED |
| drizzle-orm | ^0.45.2 | No change (schema extension only) | SATISFIED |
| chalk | ^5.6.2 | No change | SATISFIED |
| cli-table3 | ^0.6.5 | No change | SATISFIED |
| commander | ^14.0.3 | No change (add --judge flag) | SATISFIED |

## Sources

- OpenAI Structured Outputs guide: https://platform.openai.com/docs/guides/structured-outputs
- Zod 4 compatibility fix (openai-node v6.7.0): https://github.com/openai/openai-node/issues/1602 -- RESOLVED
- Zod 4 discriminated union issue (OPEN): https://github.com/openai/openai-node/issues/1709 -- workaround: use simple z.object()
- Zod 4 support tracking: https://github.com/openai/openai-node/issues/1576
- LLM-as-judge best practices: https://www.confident-ai.com/blog/why-llm-as-a-judge-is-the-best-llm-evaluation-method
- LLM-as-judge evaluation templates: https://www.montecarlodata.com/blog-llm-as-judge/
- LLM-as-judge complete guide: https://www.evidentlyai.com/llm-guide/llm-as-a-judge
- OpenAI Node SDK structured output internals: https://deepwiki.com/openai/openai-node/5.4-automated-parsing-with-zod
- Using zodResponseFormat tutorial: https://hooshmand.net/zod-zodresponseformat-structured-outputs-openai/
