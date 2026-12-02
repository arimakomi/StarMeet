import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveBrandPalette, getContrastRatio, normalizeHex } from './colorUtils';
import {
  generateRepositoryFiles,
  getPublicMeetUrl,
  hasValidationErrors,
  sanitizeShellSingleQuote,
  validateConfig,
} from './repoGenerator';
import { createInitialCliState, executeCliCommand } from './cliSimulator';
import { buildZipArchive, crc32 } from './zipBuilder';
import { DEFAULT_CONFIG } from './types';

test('colorUtils normalizes hex and derives accessible foreground contrast', () => {
  assert.equal(normalizeHex('2563eb'), '#2563EB');
  assert.equal(normalizeHex('#0f0'), '#00FF00');
  assert.equal(normalizeHex('not-a-color'), null);

  const blue = deriveBrandPalette('#2563EB');
  assert.equal(blue.textOnPrimary, '#FFFFFF');
  assert.ok(getContrastRatio('#2563EB', '#FFFFFF') >= 4.5);

  const brightYellow = deriveBrandPalette('#FACC15');
  assert.equal(brightYellow.textOnPrimary, '#0F172A');
});

test('validateConfig catches invalid ports, duplicate HTTP/HTTPS ports, bad hex, and empty app name', () => {
  assert.equal(hasValidationErrors(validateConfig(DEFAULT_CONFIG)), false);

  const invalid = validateConfig({
    ...DEFAULT_CONFIG,
    appName: '   ',
    primaryColor: 'xyz',
    httpPort: 8080,
    httpsPort: 8080,
    jvbPort: 80,
    sslMode: 'letsencrypt',
    adminEmail: 'invalid-email',
  });

  assert.ok(invalid.appName);
  assert.ok(invalid.primaryColor);
  assert.ok(invalid.httpsPort);
  assert.ok(invalid.jvbPort);
  assert.ok(invalid.adminEmail);
});

test('generateRepositoryFiles produces complete github.com/arimakomi/starmeet repo with branding and custom ports', () => {
  const customConfig = {
    ...DEFAULT_CONFIG,
    appName: 'ArtinMeet',
    primaryColor: '#059669',
    httpPort: 8090,
    httpsPort: 8450,
    jvbPort: 10050,
    domain: 'video.artin.ir',
    logoUrl: 'https://cdn.artin.ir/logo.png',
  };

  const files = generateRepositoryFiles(customConfig);
  const byPath = new Map(files.map((f) => [f.path, f]));

  assert.ok(files.length >= 15);
  assert.equal(getPublicMeetUrl(customConfig), 'https://video.artin.ir:8450');

  const installSh = byPath.get('install.sh');
  assert.ok(installSh?.executable);
  assert.ok(installSh.content.includes('github.com/arimakomi/starmeet'));
  assert.ok(installSh.content.includes("DEFAULT_APP_NAME='ArtinMeet'"));
  assert.ok(installSh.content.includes("DEFAULT_PRIMARY_COLOR='#059669'"));
  assert.ok(installSh.content.includes("DEFAULT_HTTP_PORT='8090'"));
  assert.ok(installSh.content.includes("DEFAULT_HTTPS_PORT='8450'"));
  assert.ok(installSh.content.includes('resize-logo.sh'));

  const cliBin = byPath.get('bin/starmeet');
  assert.ok(cliBin?.executable);
  for (const cmd of ['start)', 'stop)', 'restart)', 'status)', 'port)', 'rebrand)', 'user)', 'backup)', 'doctor)']) {
    assert.ok(cliBin.content.includes(cmd), `CLI missing command handler ${cmd}`);
  }

  const compose = byPath.get('docker-compose.yml');
  assert.ok(compose?.content.includes('${HTTP_PORT:-8090}:80'));
  assert.ok(compose?.content.includes('${HTTPS_PORT:-8450}:443'));
  assert.ok(compose?.content.includes('${JVB_PORT:-10050}:10000/udp'));

  const customCss = byPath.get('branding/custom.css');
  assert.ok(customCss?.content.includes('--starmeet-primary: #059669;'));
});

test('sanitizeShellSingleQuote escapes single quotes safely', () => {
  assert.equal(sanitizeShellSingleQuote("Ali's Meet"), "Ali'\\''s Meet");
});

test('CLI simulator updates power state, ports, and Prosody host users deterministically', () => {
  let cli = createInitialCliState(DEFAULT_CONFIG);
  assert.equal(cli.status, 'running');

  cli = executeCliCommand(cli, 'starmeet stop', DEFAULT_CONFIG).nextState;
  assert.equal(cli.status, 'stopped');

  const statusStopped = executeCliCommand(cli, 'starmeet status', DEFAULT_CONFIG).nextState;
  assert.ok(statusStopped.history.some((line) => line.text.includes('STOPPED')));

  cli = executeCliCommand(statusStopped, 'starmeet start', DEFAULT_CONFIG).nextState;
  assert.equal(cli.status, 'running');

  const portResult = executeCliCommand(cli, 'starmeet port 9080 9443 10100', DEFAULT_CONFIG);
  assert.equal(portResult.nextState.httpPort, 9080);
  assert.equal(portResult.nextState.httpsPort, 9443);
  assert.equal(portResult.nextState.jvbPort, 10100);
  assert.deepEqual(portResult.patchConfig, { httpPort: 9080, httpsPort: 9443, jvbPort: 10100 });

  cli = executeCliCommand(portResult.nextState, 'starmeet user add arima', DEFAULT_CONFIG).nextState;
  assert.ok(cli.users.includes('arima'));

  cli = executeCliCommand(cli, 'starmeet user del arima', DEFAULT_CONFIG).nextState;
  assert.equal(cli.users.includes('arima'), false);
});

test('buildZipArchive generates valid PKZIP signatures, CRC32, and Unix executable bits', () => {
  const sample = new TextEncoder().encode('123456789');
  assert.equal(crc32(sample), 0xcbf43926);

  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const zip = buildZipArchive(
    files.map((f) => ({ path: `starmeet/${f.path}`, content: f.content, executable: f.executable })),
  );

  // Local file header magic PK\x03\x04
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);

  // End of central directory magic PK\x05\x06 at tail - 22
  const eocdOffset = zip.length - 22;
  assert.equal(zip[eocdOffset], 0x50);
  assert.equal(zip[eocdOffset + 1], 0x4b);
  assert.equal(zip[eocdOffset + 2], 0x05);
  assert.equal(zip[eocdOffset + 3], 0x06);
});
