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
  for (const token of [
    'cmd_menu',
    'print_links_banner',
    'cmd_edit_name',
    'cmd_edit_subtitle',
    'cmd_edit_logo',
    'cmd_edit_color',
    'cmd_edit_theme',
    'cmd_edit_domain',
    'cmd_edit_security',
    '/admin/',
    'start)',
    'stop)',
    'restart)',
    'status)',
    'menu)',
    'links)',
    'edit)',
    'port)',
    'rebrand)',
    'user)',
    'backup)',
    'doctor)',
  ]) {
    assert.ok(cliBin.content.includes(token), `CLI missing handler or helper: ${token}`);
  }

  const compose = byPath.get('docker-compose.yml');
  assert.ok(compose?.content.includes('${HTTP_PORT:-8090}:80'));
  assert.ok(compose?.content.includes('${HTTPS_PORT:-8450}:443'));
  assert.ok(compose?.content.includes('${JVB_PORT:-10050}:10000/udp'));
  assert.ok(compose?.content.includes('./branding/title.html:/usr/share/jitsi-meet/title.html:ro'));
  assert.ok(compose?.content.includes('./branding/head.html:/usr/share/jitsi-meet/head.html:ro'));
  assert.ok(compose?.content.includes('./branding/admin.html:/usr/share/jitsi-meet/admin/index.html:ro'));
  assert.ok(compose?.content.includes('./branding/assets/favicon.ico:/usr/share/jitsi-meet/favicon.ico:ro'));
  assert.ok(compose?.content.includes('./branding/assets/favicon.ico:/usr/share/jitsi-meet/images/favicon.ico:ro'));

  const customCss = byPath.get('branding/custom.css');
  assert.ok(customCss?.content.includes('--starmeet-primary: #059669;'));
  assert.ok(customCss?.content.includes("background-image: url('../images/watermark.png') !important;"));

  const titleHtml = byPath.get('branding/title.html');
  assert.ok(titleHtml?.content.includes('<title>ArtinMeet</title>'));
  assert.ok(titleHtml?.content.includes('favicon.ico'));

  const adminHtml = byPath.get('branding/admin.html');
  assert.ok(adminHtml?.content.includes('ArtinMeet'));

  const updateSh = byPath.get('update.sh');
  assert.ok(updateSh?.executable, 'update.sh should be executable');
  assert.ok(updateSh.content.includes('github.com/arimakomi/starmeet'));
  assert.ok(updateSh.content.includes('archive/refs/heads/'));
  assert.ok(updateSh.content.includes('rebuild-branding'));
  assert.ok(updateSh.content.includes('docker compose'));
  assert.ok(cliBin.content.includes('raw.githubusercontent.com/'));
  assert.ok(cliBin.content.includes('rebuild-branding)'));
});

test('sanitizeShellSingleQuote escapes single quotes safely', () => {
  assert.equal(sanitizeShellSingleQuote("Ali's Meet"), "Ali'\\''s Meet");
});

test('CLI simulator opens full interactive menu, shows Admin Panel links, and supports separate edits', () => {
  let cli = createInitialCliState(DEFAULT_CONFIG);
  assert.equal(cli.status, 'running');

  // Bare "starmeet" opens full numbered menu + Admin Panel link
  const menuRes = executeCliCommand(cli, 'starmeet', DEFAULT_CONFIG);
  assert.equal(menuRes.nextState.menuActive, true);
  assert.ok(menuRes.nextState.history.some((l) => l.text.includes('Admin Panel:')));
  assert.ok(menuRes.nextState.history.some((l) => l.text.includes('/admin/')));
  assert.ok(menuRes.nextState.history.some((l) => l.text.includes('6) Edit Meet Name')));

  // Separate edit: name
  const nameRes = executeCliCommand(menuRes.nextState, 'starmeet edit name ParsMeet', DEFAULT_CONFIG);
  assert.equal(nameRes.nextState.appName, 'ParsMeet');
  assert.deepEqual(nameRes.patchConfig, { appName: 'ParsMeet' });

  // Separate edit: color
  const colorRes = executeCliCommand(nameRes.nextState, 'starmeet edit color #059669', DEFAULT_CONFIG);
  assert.equal(colorRes.nextState.primaryColor, '#059669');
  assert.deepEqual(colorRes.patchConfig, { primaryColor: '#059669' });

  // Numeric menu choice "2" stops service
  cli = executeCliCommand(colorRes.nextState, '2', DEFAULT_CONFIG).nextState;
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

  // Update from GitHub + Jitsi Docker via both starmeet update and standalone update.sh
  const updateRes = executeCliCommand(cli, 'starmeet update', DEFAULT_CONFIG).nextState;
  assert.ok(updateRes.history.some((l) => l.text.includes('GitHub')));
  assert.ok(updateRes.history.some((l) => l.text.includes('Jitsi Meet')));
  assert.ok(updateRes.history.some((l) => l.text.includes('SQLite')));

  const legacyUpdateRes = executeCliCommand(
    updateRes,
    'curl -fsSL https://raw.githubusercontent.com/arimakomi/starmeet/main/update.sh | sudo bash',
    DEFAULT_CONFIG,
  ).nextState;
  assert.ok(legacyUpdateRes.history.some((l) => l.text.includes('StarMeet Updated Successfully')));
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

test('markdownParser safely parses generated README hero, tables, code fences, anchors, and strips unsafe hrefs', async () => {
  const { isSafeHref, parseInlineTokens, parseMarkdownBlocks } = await import('./markdownParser');

  assert.equal(isSafeHref('https://github.com/arimakomi/starmeet'), true);
  assert.equal(isSafeHref('#quick-install'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);

  const inline = parseInlineTokens('Install **StarMeet** via `install.sh` [bad](javascript:alert(1))');
  assert.equal(inline.some((t) => t.type === 'bold' && t.value === 'StarMeet'), true);
  assert.equal(inline.some((t) => t.type === 'code' && t.value === 'install.sh'), true);
  assert.equal(inline.some((t) => t.type === 'link'), false);

  const readme = generateRepositoryFiles({
    ...DEFAULT_CONFIG,
    appName: 'ParsMeet',
    httpsPort: 9443,
  }).find((f) => f.path === 'README.md');
  assert.ok(readme);

  const blocks = parseMarkdownBlocks(readme.content);
  const hero = blocks.find((b) => b.type === 'hero');
  assert.ok(hero && hero.type === 'hero');
  assert.equal(hero.title, 'ParsMeet');
  assert.ok(hero.tocLinks.length >= 5);

  assert.ok(blocks.some((b) => b.type === 'table' && b.rows.length > 0));
  assert.ok(blocks.some((b) => b.type === 'code' && b.code.includes('install.sh')));
  assert.ok(blocks.some((b) => b.type === 'heading' && b.anchorId === 'quick-install'));
});

test('localPortalDb registers first user as Admin with salted hash, verifies login, and enforces CRUD & role guards', async () => {
  const {
    createInitialLocalPortalDb,
    registerLocalUser,
    loginLocalUser,
    createLocalRoom,
    deleteLocalRoom,
    createLocalMeeting,
    updateUserRoleOrStatus,
    deleteLocalUser,
    recordLocalDbBackup,
  } = await import('./localPortalDb');

  let db = createInitialLocalPortalDb();
  assert.equal(db.users.length, 0);

  // First user automatically claims Admin role and password is never stored in plaintext
  const adminReg = await registerLocalUser(db, {
    fullName: 'آرتین رضایی',
    email: 'artin@starly.me',
    password: 'StrongPassword123',
  });
  assert.equal(adminReg.ok, true);
  assert.equal(adminReg.user?.role, 'admin');
  assert.ok(adminReg.sessionToken);
  db = adminReg.db;

  const storedAdmin = db.users[0];
  assert.notEqual(storedAdmin.passwordHash, 'StrongPassword123');
  assert.ok(storedAdmin.passwordSalt.length >= 16);

  // Second user registers as member
  const memberReg = await registerLocalUser(db, {
    fullName: 'سارا محمدی',
    email: 'sara@starly.me',
    password: 'MemberPass99',
  });
  assert.equal(memberReg.ok, true);
  assert.equal(memberReg.user?.role, 'member');
  db = memberReg.db;

  // Login rejects wrong password and succeeds with valid password
  const badLogin = await loginLocalUser(db, { email: 'artin@starly.me', password: 'WrongPassword' });
  assert.equal(badLogin.ok, false);

  const goodLogin = await loginLocalUser(db, { email: 'artin@starly.me', password: 'StrongPassword123' });
  assert.equal(goodLogin.ok, true);
  assert.equal(goodLogin.user?.email, 'artin@starly.me');
  db = goodLogin.db;

  // Non-admin cannot promote or delete users
  const deniedRole = updateUserRoleOrStatus(db, memberReg.user!, adminReg.user!.id, { role: 'member' });
  assert.equal(deniedRole.ok, false);

  // Admin cannot demote themselves as the sole active admin
  const selfDemote = updateUserRoleOrStatus(db, adminReg.user!, adminReg.user!.id, { role: 'member' });
  assert.equal(selfDemote.ok, false);

  // Admin promotes member to moderator, creates & deletes room, creates meeting, records backup
  const promoted = updateUserRoleOrStatus(db, adminReg.user!, memberReg.user!.id, { role: 'moderator' });
  assert.equal(promoted.ok, true);
  db = promoted.db;

  const roomRes = createLocalRoom(db, adminReg.user!, {
    title: 'اتاق طراحی',
    slug: 'design-room',
    lobbyEnabled: true,
    hasPasscode: false,
    maxParticipants: 40,
    isPermanent: true,
  });
  assert.equal(roomRes.ok, true);
  db = roomRes.db;
  assert.ok(db.rooms.some((r) => r.slug === 'design-room'));

  const meetRes = createLocalMeeting(db, adminReg.user!, {
    title: 'مرور اسپرینت',
    roomSlug: 'design-room',
    date: '2026-12-08',
    time: '15:00',
    durationMinutes: 45,
    notes: 'تست',
  });
  assert.equal(meetRes.ok, true);
  db = meetRes.db;

  db = deleteLocalRoom(db, adminReg.user!, roomRes.room!.id);
  assert.equal(db.rooms.some((r) => r.slug === 'design-room'), false);

  const delMember = deleteLocalUser(db, adminReg.user!, memberReg.user!.id);
  assert.equal(delMember.ok, true);
  db = recordLocalDbBackup(delMember.db, adminReg.user!.fullName);
  assert.ok(db.lastBackupAt);
});

test('portalGenerator and repoGenerator bundle self-hosted SQLite portal into install.sh, update.sh, and docker-compose.yml', () => {
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const dockerfile = byPath.get('portal/Dockerfile');
  const serverJs = byPath.get('portal/server.js');
  const portalHtml = byPath.get('portal/public/index.html');
  const initDbSh = byPath.get('scripts/init-db.sh');
  const compose = byPath.get('docker-compose.yml');
  const installSh = byPath.get('install.sh');
  const updateSh = byPath.get('update.sh');
  const upgradeSh = byPath.get('upgrade.sh');
  const cliBin = byPath.get('bin/starmeet');

  assert.ok(dockerfile?.content.includes('node:22-alpine'));
  assert.ok(dockerfile?.content.includes(`RUN echo '{"type":"module"}' > /app/package.json`));
  assert.equal(dockerfile?.content.includes("RUN printf '{\"type\":\"module\"}\n"), false);
  assert.ok(serverJs?.content.includes("from 'node:sqlite'"));
  assert.ok(serverJs?.content.includes('scryptSync'));
  assert.ok(serverJs?.content.includes('BEGIN IMMEDIATE'));
  assert.ok(portalHtml?.content.includes('nb-card'));
  assert.ok(initDbSh?.executable);
  assert.ok(compose?.content.includes('portal:'));
  assert.ok(compose?.content.includes('./data:/data'));
  assert.ok(installSh?.content.includes('scripts/init-db.sh'));
  assert.ok(updateSh?.content.includes('scripts/init-db.sh'));
  assert.ok(updateSh?.content.includes('PORTAL_PORT'));
  assert.ok(updateSh?.content.includes('--no-self-update'));
  assert.ok(updateSh?.content.includes('sync_dir_files'));
  assert.ok(upgradeSh?.executable);
  assert.ok(upgradeSh?.content.includes('update.sh?t='));
  assert.ok(cliBin?.content.includes('cmd_db'));

  const cli = createInitialCliState(DEFAULT_CONFIG);
  const dbStatus = executeCliCommand(cli, 'starmeet db status', DEFAULT_CONFIG).nextState;
  assert.ok(dbStatus.history.some((l) => l.text.includes('SQLite')));
});

test('IP-first Jitsi connection fixes, Neo-Brutalism Jitsi theme, HttpOnly cookie auth, and synced displayName/subject are bundled', () => {
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const compose = byPath.get('docker-compose.yml')!.content;
  assert.ok(compose.includes('XMPP_GUEST_DOMAIN=guest.meet.jitsi'));
  assert.ok(compose.includes('ENABLE_XMPP_WEBSOCKET='));
  assert.ok(compose.includes('ENABLE_COLIBRI_WEBSOCKET='));
  assert.ok(compose.includes('DOCKER_HOST_ADDRESS=${SERVER_IP:-'));
  assert.ok(compose.includes('HTTPS_PORT=${HTTPS_PORT:-'));

  const customConfig = byPath.get('branding/custom-config.js')!.content;
  assert.ok(customConfig.includes("config.bosh = _smOrigin + _smBasePath + '/http-bind'"));
  assert.ok(customConfig.includes('/xmpp-websocket'));
  assert.ok(customConfig.includes('if (!config.subject)'));

  const customCss = byPath.get('branding/custom.css')!.content;
  assert.ok(customCss.includes('--starmeet-yellow: #FFE600;'));
  assert.ok(customCss.includes('.toolbox-content-items'));
  assert.ok(customCss.includes('.subject-info-container'));

  const installSh = byPath.get('install.sh')!.content;
  assert.ok(installSh.includes('SERVER_IP'));
  assert.ok(installSh.includes('REDIRECT_DOMAIN'));
  assert.ok(installSh.includes('STARMEET_REDIRECT_DOMAIN'));

  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes("SESSION_COOKIE_NAME = 'starmeet_sid'"));
  assert.ok(serverJs.includes('HttpOnly'));
  assert.ok(serverJs.includes('SameSite=Lax'));
  assert.ok(serverJs.includes('httpsPort: HTTPS_PORT'));

  const portalHtml = byPath.get('portal/public/index.html')!.content;
  assert.ok(portalHtml.includes('userInfo.displayName='));
  assert.ok(portalHtml.includes('config.subject='));
  assert.ok(portalHtml.includes('window.location.hostname'));
  assert.equal(portalHtml.includes('firstAdminNotice'), false);
  assert.equal(portalHtml.includes('اولین حساب ثبت‌نام‌شده'), false);
});

test('installer, CLI, portal, and simulator support IP auto-detection, proxy y/n prompt, conditional domain, and all 4 ports', () => {
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const installSh = byPath.get('install.sh')!.content;
  assert.ok(installSh.includes('detect_server_ip()'));
  assert.ok(installSh.includes('USE_PROXY_YN'));
  assert.ok(installSh.includes('PORTAL_PORT'));
  assert.equal(installSh.includes('${PUBLIC_DOMAIN}'), false, 'install.sh must not have unbound ${PUBLIC_DOMAIN}');

  const cliBin = byPath.get('bin/starmeet')!.content;
  assert.ok(cliBin.includes('detect_server_ip()'));
  assert.ok(cliBin.includes('domain|ip|proxy)'));
  assert.ok(cliBin.includes('new_portal'));
  assert.ok(cliBin.includes('compose up -d --force-recreate web jvb portal'));

  const compose = byPath.get('docker-compose.yml')!.content;
  assert.ok(compose.includes('STARMEET_SSL_MODE=${STARMEET_SSL_MODE:-self-signed}'));

  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes('portalPort: PORT'));
  assert.ok(serverJs.includes('sslMode: SSL_MODE'));

  const portalHtml = byPath.get('portal/public/index.html')!.content;
  assert.ok(portalHtml.includes('isProxiedHost'));

  // CLI simulator: 4-port update & edit ip (direct IP vs proxied domain)
  let cli = createInitialCliState(DEFAULT_CONFIG);
  const port4 = executeCliCommand(cli, 'starmeet port 9080 9443 10100 3090', DEFAULT_CONFIG);
  assert.equal(port4.nextState.portalPort, 3090);
  assert.deepEqual(port4.patchConfig, { httpPort: 9080, httpsPort: 9443, jvbPort: 10100, portalPort: 3090 });

  const ipOnly = executeCliCommand(port4.nextState, 'starmeet edit ip 185.120.44.10', DEFAULT_CONFIG);
  assert.equal(ipOnly.nextState.domain, '185.120.44.10');
  assert.deepEqual(ipOnly.patchConfig, { domain: '185.120.44.10', sslMode: 'self-signed' });

  const proxied = executeCliCommand(ipOnly.nextState, 'starmeet edit ip 185.120.44.10 meet.starly.me', DEFAULT_CONFIG);
  assert.equal(proxied.nextState.domain, 'meet.starly.me');
  assert.deepEqual(proxied.patchConfig, { domain: 'meet.starly.me', sslMode: 'reverse-proxy' });
});

test('per-port proxy paths work across installer, CLI, portal, Jitsi custom-config, Nginx conf, updater, and simulator', async () => {
  const { normalizeProxyPath } = await import('./repoGenerator');

  assert.equal(normalizeProxyPath('meet/', '/meet'), '/meet');
  assert.equal(normalizeProxyPath('/', '/'), '/');
  assert.equal(normalizeProxyPath('none', '/http'), '');
  assert.equal(normalizeProxyPath('  /panel/  ', '/'), '/panel');

  const customPathsConfig = {
    ...DEFAULT_CONFIG,
    domain: 'meet.starly.me',
    sslMode: 'reverse-proxy' as const,
    proxyPaths: {
      portal: '/panel',
      https: '/rooms',
      http: '/legacy-http',
      jvb: '/jvb-ws',
    },
  };

  const files = generateRepositoryFiles(customPathsConfig);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const installSh = byPath.get('install.sh')!.content;
  assert.ok(installSh.includes('normalize_proxy_path()'));
  assert.ok(installSh.includes('PORTAL_PROXY_PATH'));
  assert.ok(installSh.includes('HTTPS_PROXY_PATH'));
  assert.ok(installSh.includes('HTTP_PROXY_PATH'));
  assert.ok(installSh.includes('JVB_PROXY_PATH'));

  const cliBin = byPath.get('bin/starmeet')!.content;
  assert.ok(cliBin.includes('generate_nginx_proxy_file()'));
  assert.ok(cliBin.includes('domain|ip|proxy)'));
  assert.ok(cliBin.includes('PORTAL_PROXY_PATH'));
  assert.ok(cliBin.includes('HTTPS_PROXY_PATH'));

  const compose = byPath.get('docker-compose.yml')!.content;
  assert.ok(compose.includes('PORTAL_PROXY_PATH=${PORTAL_PROXY_PATH:-/}'));
  assert.ok(compose.includes('HTTPS_PROXY_PATH=${HTTPS_PROXY_PATH:-/meet}'));
  assert.ok(compose.includes('HTTP_PROXY_PATH=${HTTP_PROXY_PATH:-/http}'));
  assert.ok(compose.includes('JVB_PROXY_PATH=${JVB_PROXY_PATH:-/colibri-ws}'));

  const customConfig = byPath.get('branding/custom-config.js')!.content;
  assert.ok(customConfig.includes("var _smProxyPath = '/rooms'"));
  assert.ok(customConfig.includes("_smOrigin + _smBasePath + '/http-bind'"));

  const nginxConf = byPath.get('nginx/starmeet-proxy.conf')!.content;
  assert.ok(nginxConf.includes('location ^~ /panel/'));
  assert.ok(nginxConf.includes('location ^~ /rooms/'));
  assert.ok(nginxConf.includes('location ^~ /legacy-http/'));
  assert.ok(nginxConf.includes('location ^~ /jvb-ws'));

  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes('PORTAL_PROXY_PATH'));
  assert.ok(serverJs.includes('__STARMEET_PROXY_PATHS__'));

  const portalHtml = byPath.get('portal/public/index.html')!.content;
  assert.ok(portalHtml.includes('getPortalApiBase()'));
  assert.ok(portalHtml.includes('bootstrap.proxyPaths'));

  const updateSh = byPath.get('update.sh')!.content;
  assert.ok(updateSh.includes('ensure_env_key "PORTAL_PROXY_PATH"'));
  assert.ok(updateSh.includes('ensure_env_key "HTTPS_PROXY_PATH"'));

  // Simulator: valid per-port proxy paths + collision guard
  const cli = createInitialCliState(DEFAULT_CONFIG);
  const customProxy = executeCliCommand(
    cli,
    'starmeet edit proxy 185.120.44.10 meet.starly.me /panel /meet none /jvb-ws',
    DEFAULT_CONFIG,
  );
  assert.deepEqual(customProxy.nextState.proxyPaths, {
    portal: '/panel',
    https: '/meet',
    http: '',
    jvb: '/jvb-ws',
  });

  const collision = executeCliCommand(
    customProxy.nextState,
    'starmeet edit proxy 185.120.44.10 meet.starly.me /same /same',
    DEFAULT_CONFIG,
  );
  assert.ok(collision.nextState.history.some((l) => l.kind === 'error' && l.text.includes('cannot be identical')));
});

test('subpath Jitsi /libs asset fix (Portal internal bridge + Nginx regex) and dynamic terminal Connection Guide are bundled', () => {
  const files = generateRepositoryFiles({
    ...DEFAULT_CONFIG,
    domain: 'meet.starly.me',
    httpsPort: 998,
    httpPort: 999,
    portalPort: 3080,
    jvbPort: 10000,
    sslMode: 'reverse-proxy',
    proxyPaths: {
      portal: '/',
      https: '/q',
      http: '/p',
      jvb: '/colibri-ws',
    },
  });
  const byPath = new Map(files.map((f) => [f.path, f]));

  // Portal internal Jitsi asset & WebSocket bridge prevents Missing /libs/lib-jitsi-meet.min.js
  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes("import https from 'node:https'"));
  assert.ok(serverJs.includes("import tls from 'node:tls'"));
  assert.ok(serverJs.includes('resolveJitsiUpstreamPath'));
  assert.ok(serverJs.includes("'/libs/'"));
  assert.ok(serverJs.includes('proxyHttpToJitsiWeb'));
  assert.ok(serverJs.includes("server.on('upgrade'"));

  const compose = byPath.get('docker-compose.yml')!.content;
  assert.ok(compose.includes('JITSI_WEB_HOST=web'));
  assert.ok(compose.includes('JITSI_WEB_PORT=443'));

  // Nginx config explicitly routes root-relative Jitsi assets when Meet is on subpath /q
  const nginxConf = byPath.get('nginx/starmeet-proxy.conf')!.content;
  assert.ok(nginxConf.includes('location ~ ^/(libs|css|images|static|fonts|lang|sounds|about|admin)/'));
  assert.ok(nginxConf.includes('location ^~ /q/'));
  assert.ok(nginxConf.includes('proxy_pass https://127.0.0.1:998;'));

  // CLI outputs complete dynamic Connection Guide + starmeet guide command
  const cliBin = byPath.get('bin/starmeet')!.content;
  assert.ok(cliBin.includes('Connection & Proxy Setup Guide'));
  assert.ok(cliBin.includes('cmd_proxy_guide()'));
  assert.ok(cliBin.includes('guide|proxy)'));
  assert.ok(cliBin.includes('Nginx Proxy Manager (NPM)'));
  assert.ok(cliBin.includes('Caddyfile Snippet'));

  // Simulator supports starmeet guide
  const cli = createInitialCliState(DEFAULT_CONFIG);
  const guide = executeCliCommand(cli, 'starmeet guide', DEFAULT_CONFIG).nextState;
  assert.ok(guide.history.some((l) => l.text.includes('Nginx Proxy Manager')));
  assert.ok(guide.history.some((l) => l.text.includes('Caddyfile')));
});

test('full Jitsi Meet Neo-Brutalism theme covers menus/dialogs/tooltips/sidebars/contrast without double-layering and fixes conference timer from 00:00', () => {
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const customCss = byPath.get('branding/custom.css')!.content;
  const importIdx = customCss.indexOf('@import url(');
  const rootIdx = customCss.indexOf(':root {');
  assert.ok(importIdx >= 0 && importIdx < rootIdx, '@import must appear before :root in custom.css');

  for (const selector of [
    '.toolbox-button-wth-dialog.context-menu',
    '[role="menu"]',
    '[class*="contextMenu"]:not(.toolbox-button-wth-dialog)',
    '[role="menuitem"]',
    '[role="dialog"],',
    '[role="dialog"] [class$="-sidebar"]',
    '[role="dialog"]:has([class*="-sidebar"]) [class$="-header"]',
    'width: calc(100% - 24px) !important;',
    'margin-inline: 12px !important;',
    '.video-quality-dialog-slider-container',
    'input[type="range"]',
    '#modal-dialog-ok-button',
    '#videoResolutionLabel',
    '#sideToolbarContainer',
    '.participants_pane',
    '[role="tooltip"]',
    '[class$="-tooltip"]',
    '.toolbox-button .toolbox-icon.hangup-button svg',
    '.starmeet-live-timer',
    '[data-starmeet-raw-timer="1"]',
    '.subject .participants-count',
    '.videocontainer .displayname',
  ]) {
    assert.ok(customCss.includes(selector), `custom.css missing selector: ${selector}`);
  }

  // Ensure we never regress to styling raw .context-menu (which double-borders toolbar buttons)
  assert.equal(customCss.includes('\n.context-menu,\n'), false);

  const headHtml = byPath.get('branding/head.html')!.content;
  assert.ok(headHtml.includes('css/custom.css?v=nb10'));
  assert.ok(headHtml.includes('window.__STARMEET_BRAND__'));
  assert.ok(headHtml.includes('measureServerSkew'));
  assert.ok(headHtml.includes('starmeet-live-timer'));
  assert.ok(headHtml.includes('roomSessions'));
  assert.ok(headHtml.includes('cleanTopSubjectBar'));
  assert.ok(headHtml.includes('enforceDirectAccessGate'));
  assert.ok(headHtml.includes('guardWelcomeRedirect'));

  // Validate every inline <script> in branding/head.html compiles cleanly as JS
  const scripts = [...headHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2);
  for (const m of scripts) {
    assert.doesNotThrow(() => new Function(m[1]), 'head.html inline script must be valid JS');
  }

  const customConfig = byPath.get('branding/custom-config.js')!.content;
  assert.ok(customConfig.includes('config.hideConferenceTimer = false;'));
  assert.ok(customConfig.includes("autoHide: ['subject', 'conference-timer']"));
  assert.ok(customConfig.includes('config.disableThirdPartyRequests = false;'));
  assert.ok(customConfig.includes('config.gravatar = { disabled: true };'));
  assert.ok(customConfig.includes('config.enableWelcomePage = false;'));

  const installSh = byPath.get('install.sh')!.content;
  const cliBin = byPath.get('bin/starmeet')!.content;
  for (const script of [installSh, cliBin]) {
    assert.ok(script.includes("<<'STARMEET_CUSTOM_CSS'"));
    assert.ok(script.includes("<<'STARMEET_HEAD_JS'"));
    assert.ok(script.includes('config.hideConferenceTimer = false;'));
    assert.ok(script.includes('config.conferenceInfo'));
    assert.ok(script.includes('config.disableThirdPartyRequests = false;'));
    assert.ok(script.includes('config.enableWelcomePage = false;'));
    assert.ok(script.includes('css/custom.css?v=nb10'));
  }
});

test('user profile photo upload, magic-byte validation, local DB storage, and Jitsi Meet avatarURL sync work end-to-end', async () => {
  const {
    createInitialLocalPortalDb,
    isSafeAvatarDataUrl,
    registerLocalUser,
    updateLocalUserAvatar,
  } = await import('./localPortalDb');

  const validPngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';

  assert.equal(isSafeAvatarDataUrl(validPngDataUrl), true);
  assert.equal(isSafeAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
  assert.equal(isSafeAvatarDataUrl('javascript:alert(1)'), false);

  let db = createInitialLocalPortalDb();
  const reg = await registerLocalUser(db, {
    fullName: 'سارا کریمی',
    email: 'sara@example.com',
    password: 'password123',
  });
  assert.equal(reg.ok, true);
  assert.equal(reg.user!.avatarDataUrl, null);
  db = reg.db;

  // Reject unsafe SVG data URL
  const badAvatar = updateLocalUserAvatar(db, reg.user!, 'data:image/svg+xml;base64,PHN2Zz4=');
  assert.equal(badAvatar.ok, false);

  // Accept valid PNG data URL
  const savedAvatar = updateLocalUserAvatar(db, reg.user!, validPngDataUrl);
  assert.equal(savedAvatar.ok, true);
  assert.equal(savedAvatar.user!.avatarDataUrl, validPngDataUrl);
  db = savedAvatar.db;
  assert.ok(db.logs[0].action.includes('عکس پروفایل'));

  // Remove avatar cleanly
  const cleared = updateLocalUserAvatar(db, savedAvatar.user!, null);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.user!.avatarDataUrl, null);

  // Verify generated repo files wire server API, Docker volume, portal UI, and Jitsi head.html sync
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));

  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes("const AVATARS_DIR = path.resolve(path.dirname(DB_PATH), 'avatars')"));
  assert.ok(serverJs.includes('ALTER TABLE users ADD COLUMN avatar_file TEXT'));
  assert.ok(serverJs.includes("pathname === '/api/profile/avatar'"));
  assert.ok(serverJs.includes("pathname.startsWith('/api/avatars/')"));
  assert.ok(serverJs.includes('parseAndValidateAvatarDataUrl'));
  assert.ok(serverJs.includes('isSameOriginMutation'));
  assert.ok(serverJs.includes('resolved.startsWith(AVATARS_DIR + path.sep)'));

  const portalHtml = byPath.get('portal/public/index.html')!.content;
  assert.ok(portalHtml.includes('id="avatarFileInput"'));
  assert.ok(portalHtml.includes('id="uploadAvatarBtn"'));
  assert.ok(portalHtml.includes('id="removeAvatarBtn"'));
  assert.ok(portalHtml.includes('cropAvatarFileToDataUrl'));
  assert.ok(portalHtml.includes("userInfo.avatarURL="));
  assert.ok(portalHtml.includes("'/images/avatars/'"));

  const compose = byPath.get('docker-compose.yml')!.content;
  assert.ok(compose.includes('./data/avatars:/usr/share/jitsi-meet/images/avatars:ro'));

  const initDb = byPath.get('scripts/init-db.sh')!.content;
  assert.ok(initDb.includes('${DATA_DIR}/avatars'));

  const updateSh = byPath.get('update.sh')!.content;
  assert.ok(updateSh.includes('avatars_backup'));

  const headHtml = byPath.get('branding/head.html')!.content;
  assert.ok(headHtml.includes('bootstrapAvatarFromHashOrPortal'));
  assert.ok(headHtml.includes("readHashUserInfo('userInfo.avatarURL')"));
  assert.ok(headHtml.includes("type: 'SETTINGS_UPDATED'"));
  assert.ok(headHtml.includes('loadableAvatarUrl'));
  assert.ok(headHtml.includes('changeLocalAvatarUrl'));
  assert.ok(headHtml.includes("sendCommand('avatar-url'"));
  assert.ok(headHtml.includes("'/api/auth/me'"));
  assert.ok(headHtml.includes('probeAvatarFallback'));

  const customCss = byPath.get('branding/custom.css')!.content;
  assert.ok(customCss.includes('[class*="avatar"] img'));
  assert.ok(customCss.includes('object-fit: cover !important;'));
});

test('direct Meet access and arbitrary uncreated room URLs are blocked across Portal, Jitsi head.html, and Nginx', () => {
  const files = generateRepositoryFiles({
    ...DEFAULT_CONFIG,
    domain: 'meet.starly.me',
    sslMode: 'reverse-proxy',
    proxyPaths: { portal: '/', https: '/q', http: '/p', jvb: '/colibri-ws' },
  });
  const byPath = new Map(files.map((f) => [f.path, f]));

  const serverJs = byPath.get('portal/server.js')!.content;
  assert.ok(serverJs.includes('isAuthorizedRoomSlug'));
  assert.ok(serverJs.includes("pathname === '/api/rooms/check'"));
  assert.ok(serverJs.includes("pathname === '/api/rooms/quick'"));
  assert.ok(serverJs.includes('?blocked=direct'));
  assert.ok(serverJs.includes("'Access-Control-Allow-Origin': '*'"));

  const portalHtml = byPath.get('portal/public/index.html')!.content;
  assert.ok(portalHtml.includes('id="directBlockedNotice"'));
  assert.ok(portalHtml.includes('registerQuickRoomOnServer'));
  assert.ok(portalHtml.includes("'/api/rooms/quick'"));
  assert.ok(portalHtml.includes("'/api/avatars/'"));

  const headHtml = byPath.get('branding/head.html')!.content;
  assert.ok(headHtml.includes("meetPath: '/q'"));
  assert.ok(headHtml.includes('/api/rooms/check?slug='));
  assert.ok(headHtml.includes('?blocked=direct'));

  const nginxConf = byPath.get('nginx/starmeet-proxy.conf')!.content;
  assert.ok(nginxConf.includes('location = /q { return 302 /?blocked=direct; }'));
  assert.ok(nginxConf.includes('location = /q/ { return 302 /?blocked=direct; }'));

  const updateSh = byPath.get('update.sh')!.content;
  assert.ok(updateSh.includes('--force-recreate --no-deps web portal'));
});

test('all terminal scripts, installer prompts, and CLI output are strictly English with zero Persian text', () => {
  const files = generateRepositoryFiles(DEFAULT_CONFIG);
  const byPath = new Map(files.map((f) => [f.path, f]));
  const persianRe = /[\u0600-\u06FF]/;

  // Standalone terminal scripts must contain zero Persian characters anywhere
  for (const scriptPath of [
    'update.sh',
    'upgrade.sh',
    'uninstall.sh',
    'scripts/backup.sh',
    'scripts/init-db.sh',
    'scripts/resize-logo.sh',
    'scripts/ssl-setup.sh',
  ]) {
    const content = byPath.get(scriptPath)!.content;
    assert.equal(persianRe.test(content), false, `${scriptPath} must not contain Persian characters`);
  }

  // In install.sh and bin/starmeet, strip embedded browser heredocs (custom.css & admin.html)
  // and verify all shell/terminal code, prompts, defaults, and banners are 100% English
  for (const scriptPath of ['install.sh', 'bin/starmeet']) {
    const content = byPath.get(scriptPath)!.content;
    const withoutBrowserHeredocs = content
      .replace(/cat >> "\$\{INSTALL_DIR\}\/branding\/custom\.css" <<'STARMEET_CUSTOM_CSS'[\s\S]*?STARMEET_CUSTOM_CSS/g, '')
      .replace(/cat > "\$\{INSTALL_DIR\}\/branding\/admin\.html" <<EOF[\s\S]*?\nEOF/g, '');
    assert.equal(
      persianRe.test(withoutBrowserHeredocs),
      false,
      `${scriptPath} terminal prompts/output must be strictly English`,
    );
  }
});




