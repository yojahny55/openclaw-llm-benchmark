import { z } from 'zod';

export const ModelSchema = z.object({
  name: z.string().min(1),
  id: z.string().min(1),
  provider: z.string().default('openclaw'),
});

export const ConfigSchema = z.object({
  models: z.array(ModelSchema).min(1, 'At least one model must be configured'),
  openclaw: z.object({
    base_url: z.string().url('openclaw.base_url must be a valid URL'),
    api_key: z.string().optional(),
  }),
  defaults: z.object({
    temperature: z.number().min(0).max(2).default(0),
    max_tokens: z.number().positive().default(2048),
  }).default({ temperature: 0, max_tokens: 2048 }),
});

export type Config = z.infer<typeof ConfigSchema>;
export type ModelConfigSchema = z.infer<typeof ModelSchema>;
