import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ spawnSync: vi.fn(), overrides: new Map() }));

vi.mock('node:child_process', () => ({ spawnSync: mocks.spawnSync, default: { spawnSync: mocks.spawnSync } }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: actual,
    readFileSync: (file, ...rest) => {
      for (const [suffix, contents] of mocks.overrides) {
        if (String(file).endsWith(suffix)) return contents;
      }
      return actual.readFileSync(file, ...rest);
    },
  };
});

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function runIcons({ argv = [], env = {} } = {}) {
  vi.resetModules();
  vi.stubEnv('WRAPPER_PROFILE', undefined);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'generate-icons.mjs', ...argv]);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`process.exit(${code})`);
  });
  await import('../scripts/generate-icons.mjs');
}

beforeEach(() => {
  mocks.spawnSync.mockReset();
  mocks.overrides.clear();
});

describe('generate-icons.mjs', () => {
  it('invokes the Tauri CLI icon generator on the default profile icon source', async () => {
    mocks.spawnSync.mockReturnValue({ status: 0 });
    await runIcons();

    expect(mocks.spawnSync).toHaveBeenCalledTimes(1);
    const [command, args, options] = mocks.spawnSync.mock.calls[0];
    expect(command).toBe('npx');
    expect(args.slice(0, 3)).toEqual(['--yes', '@tauri-apps/cli@2', 'icon']);
    expect(args[3]).toBe(path.resolve(rootDir, 'profiles', '../../ai-broker-web/public/android-chrome-512x512.png'));
    expect(args.slice(4)).toEqual(['-o', path.join(rootDir, 'src-tauri', 'icons')]);
    expect(options).toMatchObject({ cwd: rootDir, stdio: 'inherit' });
    expect(console.log.mock.calls.at(-1)[0]).toContain('icons written');
  });

  it('resolves iconSource relative to the profile file for --profile', async () => {
    mocks.overrides.set('profiles/custom.json', JSON.stringify({ iconSource: './brand/icon.png' }));
    mocks.spawnSync.mockReturnValue({ status: 0 });
    await runIcons({ argv: ['--profile', 'custom'] });
    expect(mocks.spawnSync.mock.calls[0][1][3]).toBe(path.join(rootDir, 'profiles', 'brand', 'icon.png'));
  });

  it('honours WRAPPER_PROFILE', async () => {
    mocks.overrides.set('profiles/envp.json', JSON.stringify({ iconSource: './e.png' }));
    mocks.spawnSync.mockReturnValue({ status: 0 });
    await runIcons({ env: { WRAPPER_PROFILE: 'envp' } });
    expect(mocks.spawnSync.mock.calls[0][1][3]).toBe(path.join(rootDir, 'profiles', 'e.png'));
  });

  it('fails before spawning anything when the profile has no iconSource', async () => {
    mocks.overrides.set('profiles/noicon.json', JSON.stringify({ appName: 'x' }));
    await expect(runIcons({ argv: ['--profile', 'noicon'] })).rejects.toThrow(
      'profiles/noicon.json has no "iconSource"',
    );
    expect(mocks.spawnSync).not.toHaveBeenCalled();
  });

  it('exits with the CLI exit status and an explanatory message when generation fails', async () => {
    mocks.spawnSync.mockReturnValue({ status: 3 });
    await expect(runIcons()).rejects.toThrow('process.exit(3)');
    expect(console.error.mock.calls[0][0]).toContain('icon generation failed');
  });

  it('exits with 1 when the CLI could not be spawned at all', async () => {
    mocks.spawnSync.mockReturnValue({ status: null, error: new Error('ENOENT') });
    await expect(runIcons()).rejects.toThrow('process.exit(1)');
  });
});
