import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import YAML from 'yaml';
import { ConfigSchema, type Config } from './schema.js';

const CONFIG_FILENAME = 'llm-bench.yaml';
const HOME_CONFIG_PATH = join(homedir(), '.llm-bench', 'config.yaml');

/**
 * Search for the config file in standard locations.
 * Order: cwd/llm-bench.yaml -> ~/.llm-bench/config.yaml
 */
function findConfigFile(): string | null {
  const cwdPath = join(process.cwd(), CONFIG_FILENAME);
  if (existsSync(cwdPath)) return cwdPath;
  if (existsSync(HOME_CONFIG_PATH)) return HOME_CONFIG_PATH;
  return null;
}

/**
 * Load and validate the config file.
 * Searches standard locations or uses an explicit path.
 * Resolves API key from OPENCLAW_API_KEY env var if not in file.
 */
export async function loadConfig(explicitPath?: string): Promise<Config> {
  let configPath: string;

  if (explicitPath) {
    if (!existsSync(explicitPath)) {
      throw new Error(
        `Config file not found at: ${explicitPath}`
      );
    }
    configPath = explicitPath;
  } else {
    const found = findConfigFile();
    if (!found) {
      throw new Error(
        `Config file not found. Searched:\n  - ${join(process.cwd(), CONFIG_FILENAME)}\n  - ${HOME_CONFIG_PATH}\n\nCreate a config file or specify one with --config.`
      );
    }
    configPath = found;
  }

  const rawYaml = readFileSync(configPath, 'utf-8');
  const parsed = YAML.parse(rawYaml);

  // Validate with Zod schema
  const config = ConfigSchema.parse(parsed);

  // Resolve API key from environment variable if not in config
  if (!config.openclaw.api_key) {
    const envKey = process.env.OPENCLAW_API_KEY;
    if (!envKey) {
      throw new Error(
        'No API key configured. Set openclaw.api_key in llm-bench.yaml or export OPENCLAW_API_KEY.'
      );
    }
    config.openclaw.api_key = envKey;
  }

  console.error(`Config loaded from: ${configPath}`);
  return config;
}
