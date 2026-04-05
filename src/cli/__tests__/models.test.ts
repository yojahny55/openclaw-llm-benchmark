import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';

vi.mock('../../config/loader.js', () => ({
  loadConfig: vi.fn(),
}));

import { loadConfig } from '../../config/loader.js';
import { registerModelsCommand } from '../commands/models.js';

const mockLoadConfig = vi.mocked(loadConfig);

describe('models command', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerModelsCommand(program);
  });

  it('registers a "models" command on the program', () => {
    const modelsCmd = program.commands.find(c => c.name() === 'models');
    expect(modelsCmd).toBeDefined();
    expect(modelsCmd!.description()).toBe('List configured models');
  });

  it('accepts --config option', () => {
    const modelsCmd = program.commands.find(c => c.name() === 'models');
    const configOption = modelsCmd!.options.find(o => o.long === '--config');
    expect(configOption).toBeDefined();
  });

  it('calls loadConfig and outputs model names', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mockLoadConfig.mockResolvedValueOnce({
      models: [
        { name: 'GPT-4o', id: 'gpt-4o', provider: 'openclaw' },
        { name: 'Qwen', id: 'qwen-2.5', provider: 'openclaw' },
      ],
      openclaw: { base_url: 'https://api.test.com/v1' },
      defaults: { temperature: 0, max_tokens: 2048 },
    });

    await program.parseAsync(['models'], { from: 'user' });

    expect(mockLoadConfig).toHaveBeenCalledOnce();

    // Verify output contains model names
    const output = consoleSpy.mock.calls.map(c => String(c[0])).join('\n');
    expect(output).toContain('GPT-4o');
    expect(output).toContain('gpt-4o');
    expect(output).toContain('Qwen');
    expect(output).toContain('2 model(s) configured');

    consoleSpy.mockRestore();
    consoleErrSpy.mockRestore();
  });

  it('passes --config path to loadConfig', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mockLoadConfig.mockResolvedValueOnce({
      models: [{ name: 'Test', id: 'test-model', provider: 'openclaw' }],
      openclaw: { base_url: 'https://api.test.com/v1' },
      defaults: { temperature: 0, max_tokens: 2048 },
    });

    await program.parseAsync(['models', '--config', '/path/to/config.yaml'], { from: 'user' });

    expect(mockLoadConfig).toHaveBeenCalledWith('/path/to/config.yaml');

    consoleSpy.mockRestore();
    consoleErrSpy.mockRestore();
  });
});
