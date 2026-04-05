import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';

describe('Config Loader', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'llm-bench-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
    delete process.env.OPENCLAW_API_KEY;
  });

  const validYaml = `
openclaw:
  base_url: "http://localhost:3000/v1"
  api_key: "sk-test-key-123"

models:
  - name: "GPT-4o"
    id: "gpt-4o"
  - name: "Qwen 2.5"
    id: "qwen-2.5-72b"

defaults:
  temperature: 0.5
  max_tokens: 4096
`;

  const minimalYaml = `
openclaw:
  base_url: "http://localhost:3000/v1"
  api_key: "sk-test-key-123"

models:
  - name: "GPT-4o"
    id: "gpt-4o"
`;

  it('loadConfig with valid YAML returns typed Config with models array, openclaw settings, defaults', async () => {
    const configPath = join(tempDir, 'llm-bench.yaml');
    writeFileSync(configPath, validYaml);

    const { loadConfig } = await import('../loader.js');
    const config = await loadConfig(configPath);

    expect(config.models).toHaveLength(2);
    expect(config.models[0].name).toBe('GPT-4o');
    expect(config.models[0].id).toBe('gpt-4o');
    expect(config.models[1].name).toBe('Qwen 2.5');
    expect(config.openclaw.base_url).toBe('http://localhost:3000/v1');
    expect(config.openclaw.api_key).toBe('sk-test-key-123');
    expect(config.defaults.temperature).toBe(0.5);
    expect(config.defaults.max_tokens).toBe(4096);
  });

  it('loadConfig with missing models field throws ZodError with message containing "models"', async () => {
    const configPath = join(tempDir, 'llm-bench.yaml');
    writeFileSync(configPath, `
openclaw:
  base_url: "http://localhost:3000/v1"
  api_key: "sk-test"
`);

    const { loadConfig } = await import('../loader.js');
    await expect(loadConfig(configPath)).rejects.toThrow(/models/i);
  });

  it('loadConfig with invalid URL for base_url throws ZodError', async () => {
    const configPath = join(tempDir, 'llm-bench.yaml');
    writeFileSync(configPath, `
openclaw:
  base_url: "not-a-url"
  api_key: "sk-test"
models:
  - name: "GPT-4o"
    id: "gpt-4o"
`);

    const { loadConfig } = await import('../loader.js');
    await expect(loadConfig(configPath)).rejects.toThrow(/url/i);
  });

  it('loadConfig resolves api_key from OPENCLAW_API_KEY env var when not in file', async () => {
    process.env.OPENCLAW_API_KEY = 'sk-from-env-var';
    const configPath = join(tempDir, 'llm-bench.yaml');
    writeFileSync(configPath, `
openclaw:
  base_url: "http://localhost:3000/v1"
models:
  - name: "GPT-4o"
    id: "gpt-4o"
`);

    const { loadConfig } = await import('../loader.js');
    const config = await loadConfig(configPath);

    expect(config.openclaw.api_key).toBe('sk-from-env-var');
  });

  it('loadConfig throws descriptive error when config file not found (message includes search paths)', async () => {
    const { loadConfig } = await import('../loader.js');
    await expect(loadConfig('/nonexistent/path/config.yaml')).rejects.toThrow(/not found|no such file/i);
  });

  it('loadConfig applies defaults (temperature=0, max_tokens=2048) when not specified', async () => {
    const configPath = join(tempDir, 'llm-bench.yaml');
    writeFileSync(configPath, minimalYaml);

    const { loadConfig } = await import('../loader.js');
    const config = await loadConfig(configPath);

    expect(config.defaults.temperature).toBe(0);
    expect(config.defaults.max_tokens).toBe(2048);
  });

  it('ConfigSchema validates a correct config object without errors', async () => {
    const { ConfigSchema } = await import('../schema.js');
    const result = ConfigSchema.parse({
      models: [{ name: 'Test', id: 'test-model' }],
      openclaw: {
        base_url: 'http://localhost:3000/v1',
        api_key: 'sk-test',
      },
      defaults: {
        temperature: 0.7,
        max_tokens: 1024,
      },
    });

    expect(result.models).toHaveLength(1);
    expect(result.models[0].provider).toBe('openclaw');
    expect(result.openclaw.base_url).toBe('http://localhost:3000/v1');
  });
});
