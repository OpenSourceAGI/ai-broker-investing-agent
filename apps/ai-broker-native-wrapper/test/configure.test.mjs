import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fsMock = vi.hoisted(() => ({ overrides: new Map(), writes: new Map() }));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: actual,
    readFileSync: (file, ...rest) => {
      for (const [suffix, contents] of fsMock.overrides) {
        if (String(file).endsWith(suffix)) return contents;
      }
      return actual.readFileSync(file, ...rest);
    },
    writeFileSync: (file, contents) => {
      fsMock.writes.set(path.relative(rootDir, String(file)).split(path.sep).join('/'), contents);
    },
  };
});

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const baseProfile = {
  appName: 'Demo App',
  identifier: 'com.example.demo',
  url: 'https://demo.example.com',
  deepLinkScheme: 'demoapp',
  version: '2.3.4',
};

function useProfile(name, profile) {
  fsMock.overrides.set(`profiles/${name}.json`, JSON.stringify(profile));
}

async function runConfigure({ argv = [], env = {} } = {}) {
  vi.resetModules();
  fsMock.writes.clear();
  vi.stubEnv('WRAPPER_PROFILE', undefined);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'configure.mjs', ...argv]);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  await import('../scripts/configure.mjs');
  return {
    tauri: JSON.parse(fsMock.writes.get('src-tauri/tauri.conf.json')),
    scheme: fsMock.writes.get('src-tauri/src/generated_scheme.rs'),
    plist: fsMock.writes.get('src-tauri/Info.plist'),
    splash: fsMock.writes.get('dist/splash-config.js'),
  };
}

beforeEach(() => {
  fsMock.overrides.clear();
  fsMock.writes.clear();
});

describe('configure.mjs with the default ai-broker profile', () => {
  it('writes all four generated files', async () => {
    await runConfigure();
    expect([...fsMock.writes.keys()].sort()).toEqual([
      'dist/splash-config.js',
      'src-tauri/Info.plist',
      'src-tauri/src/generated_scheme.rs',
      'src-tauri/tauri.conf.json',
    ]);
  });

  it('regenerates exactly what is checked in (no drift between profile and generated files)', async () => {
    const generated = await runConfigure();
    const checkedIn = (relative) => fs.readFileSync(path.join(rootDir, relative), 'utf8');

    expect(`${JSON.stringify(generated.tauri, null, 2)}\n`).toBe(checkedIn('src-tauri/tauri.conf.json'));
    expect(generated.scheme).toBe(checkedIn('src-tauri/src/generated_scheme.rs'));
    expect(generated.plist).toBe(checkedIn('src-tauri/Info.plist'));
    expect(generated.splash).toBe(checkedIn('dist/splash-config.js'));
  });
});

describe('configure.mjs profile selection', () => {
  it('reads the profile named by --profile', async () => {
    useProfile('flag', { ...baseProfile, appName: 'From Flag' });
    const { tauri } = await runConfigure({ argv: ['--profile', 'flag'] });
    expect(tauri.productName).toBe('From Flag');
  });

  it('reads the profile named by WRAPPER_PROFILE', async () => {
    useProfile('envprofile', { ...baseProfile, appName: 'From Env' });
    const { tauri } = await runConfigure({ env: { WRAPPER_PROFILE: 'envprofile' } });
    expect(tauri.productName).toBe('From Env');
  });

  it('prefers --profile over WRAPPER_PROFILE', async () => {
    useProfile('flag', { ...baseProfile, appName: 'From Flag' });
    useProfile('envprofile', { ...baseProfile, appName: 'From Env' });
    const { tauri } = await runConfigure({ argv: ['--profile', 'flag'], env: { WRAPPER_PROFILE: 'envprofile' } });
    expect(tauri.productName).toBe('From Flag');
  });

  it('fails when the profile file does not exist', async () => {
    await expect(runConfigure({ argv: ['--profile', 'does-not-exist'] })).rejects.toThrow(/does-not-exist\.json/);
  });
});

describe('configure.mjs validation', () => {
  it.each(['appName', 'identifier', 'url', 'deepLinkScheme', 'version'])(
    'rejects a profile missing "%s"',
    async (field) => {
      const profile = { ...baseProfile };
      delete profile[field];
      useProfile('bad', profile);
      await expect(runConfigure({ argv: ['--profile', 'bad'] })).rejects.toThrow(
        `profiles/bad.json is missing required field "${field}"`,
      );
      expect(fsMock.writes.size).toBe(0);
    },
  );

  it.each(['id', 'label', 'url'])('rejects a source missing "%s"', async (field) => {
    const source = { id: 'live', label: 'Live', url: 'https://demo.example.com' };
    delete source[field];
    useProfile('bad', { ...baseProfile, sources: [source], defaultSource: 'live' });
    await expect(runConfigure({ argv: ['--profile', 'bad'] })).rejects.toThrow(
      `every entry in "sources" needs a "${field}"`,
    );
  });

  it('rejects a source field that is not a string', async () => {
    useProfile('bad', { ...baseProfile, sources: [{ id: 1, label: 'x', url: 'y' }] });
    await expect(runConfigure({ argv: ['--profile', 'bad'] })).rejects.toThrow('needs a "id"');
  });

  it('rejects a defaultSource that is not one of the sources', async () => {
    useProfile('bad', {
      ...baseProfile,
      sources: [{ id: 'live', label: 'Live', url: 'https://demo.example.com' }],
      defaultSource: 'offline',
    });
    await expect(runConfigure({ argv: ['--profile', 'bad'] })).rejects.toThrow(
      '"defaultSource" "offline" is not one of "sources"',
    );
  });
});

describe('configure.mjs output', () => {
  it('maps a minimal profile to tauri.conf.json with sensible defaults', async () => {
    useProfile('min', baseProfile);
    const { tauri } = await runConfigure({ argv: ['--profile', 'min'] });

    expect(tauri.productName).toBe('Demo App');
    expect(tauri.version).toBe('2.3.4');
    expect(tauri.identifier).toBe('com.example.demo');
    expect(tauri.app.windows[0]).toMatchObject({
      label: 'main',
      title: 'Demo App',
      url: 'index.html',
      width: 1280,
      height: 800,
      minWidth: 480,
      minHeight: 480,
      resizable: true,
      fullscreen: false,
    });
    expect(tauri.bundle.publisher).toBe('Demo App');
    expect(tauri.bundle.copyright).toBe('');
    expect(tauri.bundle.category).toBe('Productivity');
    expect(tauri.bundle.macOS.minimumSystemVersion).toBe('10.15');
    expect(tauri.plugins['deep-link'].desktop.schemes).toEqual(['demoapp']);
    expect(tauri.plugins['deep-link'].mobile).toEqual([{ scheme: ['demoapp'], appLink: false }]);
    expect(tauri.bundle).not.toHaveProperty('android');
    expect(tauri.bundle).not.toHaveProperty('iOS');
  });

  it('applies window, metadata, and platform overrides from the profile', async () => {
    useProfile('full', {
      ...baseProfile,
      productName: 'Demo Pro',
      copyright: 'Demo Inc.',
      category: 'Finance',
      shortDescription: 'Short and sweet',
      window: { title: 'Custom Title', width: 900, fullscreen: true },
      macos: { minimumSystemVersion: '12.0' },
      android: {},
      ios: { minimumSystemVersion: '16.0' },
    });
    const { tauri } = await runConfigure({ argv: ['--profile', 'full'] });

    expect(tauri.productName).toBe('Demo Pro');
    expect(tauri.app.windows[0]).toMatchObject({ title: 'Custom Title', width: 900, height: 800, fullscreen: true });
    expect(tauri.bundle).toMatchObject({
      publisher: 'Demo Inc.',
      copyright: 'Demo Inc.',
      category: 'Finance',
      shortDescription: 'Short and sweet',
      longDescription: 'Short and sweet',
    });
    expect(tauri.bundle.macOS.minimumSystemVersion).toBe('12.0');
    expect(tauri.bundle.android).toEqual({ minSdkVersion: 24 });
    expect(tauri.bundle.iOS).toEqual({ minimumSystemVersion: '16.0' });
  });

  it('honours an explicit android minSdkVersion and iOS default', async () => {
    useProfile('mobile', { ...baseProfile, android: { minSdkVersion: 28 }, ios: {} });
    const { tauri } = await runConfigure({ argv: ['--profile', 'mobile'] });
    expect(tauri.bundle.android.minSdkVersion).toBe(28);
    expect(tauri.bundle.iOS.minimumSystemVersion).toBe('14.0');
  });

  it('defaults to a single "live" source built from the profile url', async () => {
    useProfile('min', baseProfile);
    const { splash, scheme } = await runConfigure({ argv: ['--profile', 'min'] });

    expect(splash).toContain('window.__WRAPPER_APP_URL__ = "https://demo.example.com";');
    expect(splash).toContain(
      'window.__WRAPPER_SOURCES__ = [{"id":"live","label":"Demo App","url":"https://demo.example.com"}];',
    );
    expect(splash).toContain('window.__WRAPPER_DEFAULT_SOURCE__ = "live";');
    expect(scheme).toContain('pub const DEEP_LINK_SCHEME: &str = "demoapp";');
    expect(scheme).toContain('pub const APP_URL: &str = "https://demo.example.com";');
    expect(scheme).toContain('("live", "Demo App", "https://demo.example.com"),');
    expect(scheme).toContain('pub const DEFAULT_SOURCE: &str = "live";');
  });

  it('emits every configured source and uses the first as default when none is named', async () => {
    useProfile('multi', {
      ...baseProfile,
      sources: [
        { id: 'offline', label: 'Offline', url: 'index.html' },
        { id: 'live', label: 'Live', url: 'https://demo.example.com' },
      ],
    });
    const { scheme, splash } = await runConfigure({ argv: ['--profile', 'multi'] });

    expect(scheme).toContain('("offline", "Offline", "index.html"),');
    expect(scheme).toContain('("live", "Live", "https://demo.example.com"),');
    expect(scheme).toContain('pub const DEFAULT_SOURCE: &str = "offline";');
    expect(splash).toContain('window.__WRAPPER_DEFAULT_SOURCE__ = "offline";');
  });

  it('JSON-escapes source labels in the generated Rust and JS', async () => {
    useProfile('quote', {
      ...baseProfile,
      sources: [{ id: 'live', label: 'The "Best" App', url: 'https://demo.example.com' }],
    });
    const { scheme, splash } = await runConfigure({ argv: ['--profile', 'quote'] });
    expect(scheme).toContain('"The \\"Best\\" App"');
    expect(splash).toContain('The \\"Best\\" App');
  });

  it('writes camera and microphone usage strings to Info.plist, XML-escaped', async () => {
    useProfile('plist', {
      ...baseProfile,
      appName: 'A&B <Trading>',
      mediaUsage: { camera: 'Camera for KYC & selfies', microphone: 'Mic <voice>' },
    });
    const { plist } = await runConfigure({ argv: ['--profile', 'plist'] });
    expect(plist).toContain('<key>NSCameraUsageDescription</key>\n  <string>Camera for KYC &amp; selfies</string>');
    expect(plist).toContain('<key>NSMicrophoneUsageDescription</key>\n  <string>Mic &lt;voice&gt;</string>');
    expect(plist).toContain('<!-- Generated by scripts/configure.mjs from profiles/plist.json.');
  });

  it('falls back to default usage strings that name the app', async () => {
    useProfile('plist', { ...baseProfile, appName: 'A&B' });
    const { plist } = await runConfigure({ argv: ['--profile', 'plist'] });
    expect(plist).toContain('A&amp;B uses the camera when a page you open asks for it.');
    expect(plist).toContain('A&amp;B uses the microphone when a page you open asks for it.');
  });

  it('logs which profile was configured and each file written', async () => {
    useProfile('min', baseProfile);
    await runConfigure({ argv: ['--profile', 'min'] });
    const lines = console.log.mock.calls.map((call) => call[0]);
    expect(lines[0]).toContain('configured for profile "min" (Demo App, https://demo.example.com)');
    expect(lines.filter((line) => line.includes('wrote '))).toHaveLength(4);
  });
});

describe('checked-in profiles', () => {
  it.each(['ai-broker', 'example'])('%s.json is valid JSON with every required field', (name) => {
    const profile = JSON.parse(fs.readFileSync(path.join(rootDir, 'profiles', `${name}.json`), 'utf8'));
    for (const field of ['appName', 'identifier', 'url', 'deepLinkScheme', 'version']) {
      expect(profile[field], `${name}.json ${field}`).toBeTruthy();
    }
  });
});
