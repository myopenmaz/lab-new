import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => existsSync(new URL(p, ROOT));
const list = (p) => readdirSync(new URL(p, ROOT));

const gateway = read('components/StudentLoginGateway.tsx');
const teamGateway = read('components/TeamLoginGateway.tsx');
const shell = read('components/GatewayShell.tsx');
const forgot = read('components/ForgotPasswordForm.tsx');
const reset = read('components/ResetPasswordForm.tsx');
const globals = read('app/globals.css');

test('GatewayShell is the shared gateway layout and used by all gateways', async (t) => {
  assert.ok(exists('components/GatewayShell.tsx'), 'GatewayShell exists');
  for (const marker of ['gateway-page', 'gateway-card', 'gateway-brand', 'portal-switch-link', 'gateway-note']) {
    assert.ok(shell.includes(marker), `GatewayShell renders ${marker}`);
  }
  for (const [file, src] of [['components/StudentLoginGateway.tsx', gateway], ['components/TeamLoginGateway.tsx', teamGateway], ['components/ForcePasswordChange.tsx', read('components/ForcePasswordChange.tsx')], ['app/page.tsx', read('app/page.tsx')], ['app/maintenance/page.tsx', read('app/maintenance/page.tsx')]]) {
    assert.ok(/GatewayShell/.test(src), `${file} uses GatewayShell`);
  }
  assert.ok(!/className="gateway-page"/.test(gateway.replace(/GatewayShell/g, '')), 'student gateway delegates layout to GatewayShell');
  assert.ok(!/className="gateway-page"/.test(teamGateway.replace(/GatewayShell/g, '')), 'team gateway delegates layout to GatewayShell');
});

test('Student login keeps existing endpoints and drops stale email-confirmation branch', async (t) => {
  assert.ok(gateway.includes('/api/student-auth/'), 'posts to student-auth endpoints');
  assert.ok(gateway.includes('signup'), 'keeps signup mode');
  assert.ok(gateway.includes('login'), 'keeps login mode');
  assert.ok(!gateway.includes('requiresEmailConfirmation'), 'stale requiresEmailConfirmation branch removed');
  assert.ok(gateway.includes("href=\"/forgot-password\""), 'student login links to forgot password');
});

test('Team login links to team forgot-password explanation', async (t) => {
  assert.ok(teamGateway.includes('/api/auth/login'), 'keeps team login endpoint');
  assert.ok(teamGateway.includes('/forgot-password?portal=team'), 'team login links to team forgot-password');
});

test('Gateways expose accessible errors and busy states', async (t) => {
  for (const [file, src] of [['components/StudentLoginGateway.tsx', gateway], ['components/TeamLoginGateway.tsx', teamGateway], ['components/ForcePasswordChange.tsx', read('components/ForcePasswordChange.tsx')], ['components/ForgotPasswordForm.tsx', forgot], ['components/ResetPasswordForm.tsx', reset]]) {
    assert.ok(/role="alert"/.test(src), `${file} uses role="alert" for errors`);
    assert.ok(/aria-live/.test(src), `${file} uses aria-live`);
    assert.ok(/aria-busy/.test(src), `${file} sets aria-busy while submitting`);
    assert.ok(/aria-invalid/.test(src) || /invalid=\{/.test(src), `${file} wires invalid state into its password field`);
    assert.ok(/aria-describedby/.test(src) || /describedBy=\{/.test(src), `${file} wires the message via describedby`);
    assert.ok(/disabled=\{busy\}/.test(src), `${file} disables the submit button while busy`);
  }
  const passwordInput = read('components/PasswordInput.tsx');
  assert.ok(/aria-invalid/.test(passwordInput), 'PasswordInput renders aria-invalid');
  assert.ok(/aria-describedby/.test(passwordInput), 'PasswordInput renders aria-describedby');
});

test('Forgot/reset pages exist and are noindex', async (t) => {
  assert.ok(exists('app/forgot-password/page.tsx'), 'forgot-password page exists');
  assert.ok(exists('app/reset-password/page.tsx'), 'reset-password page exists');
  for (const page of ['app/forgot-password/page.tsx', 'app/reset-password/page.tsx']) {
    const src = read(page);
    assert.ok(/noindex|index:false/.test(src), `${page} sets noindex`);
    assert.ok(/robots/.test(src), `${page} exports robots metadata`);
  }
});

test('Forgot/reset UI follows the backend contract and never enumerates accounts', async (t) => {
  assert.ok(forgot.includes('/api/student-auth/password-reset/request'), 'request endpoint used');
  assert.ok(reset.includes('/api/student-auth/password-reset/confirm'), 'confirm endpoint used');
  assert.ok(reset.includes('{token,password,confirmPassword}'), 'confirm payload is {token,password,confirmPassword}');
  assert.ok(!/console\.(log|info|warn|error)\([^)]*token/.test(reset), 'reset form never logs the token');
  assert.ok(forgot.includes('إذا كان البريد مسجلاً'), 'generic non-enumerating copy present');
  assert.ok(/portal='team'|portal==='team'/.test(forgot), 'team portal explanation branch present');
  assert.ok(forgot.includes('Primary Admin'), 'team reset directs to the Primary Admin');
  assert.ok(reset.includes('غير صالح أو منتهي الصلاحية أو مستخدم'), 'generic invalid/expired/used error present');
  assert.ok(reset.includes('href="/"'), 'success state links back to login');
});

test('globals.css defines CBC tokens, sr-only and focus-visible', async (t) => {
  for (const token of ['--cbc-navy:#043172', '--cbc-blue:#2063B2', '--cbc-light-blue:#3478C9', '--cbc-ice:#E2E8F4', '--cbc-off-white:#F5F5F7', '--surface:', '--border', '--text-muted:', '--focus:', '--radius', '--shadow', '--space-']) {
    assert.ok(globals.includes(token), `globals.css defines ${token}`);
  }
  assert.ok(/\.sr-only\{/.test(globals), 'sr-only is defined');
  assert.ok(/:focus-visible\{/.test(globals), 'global focus-visible ring defined');
  assert.ok(/@font-face/.test(globals) && globals.includes('NotoKufiArabic-Regular.ttf'), 'Noto Kufi Arabic bundled via @font-face');
  assert.ok(exists('public/fonts/NotoKufiArabic-Regular.ttf'), 'font file exists');
  assert.ok(/prefers-reduced-motion:reduce/.test(globals), 'reduced motion respected');
  const occurrences = globals.split('.portal-switch-link{').length - 1;
  assert.equal(occurrences, 1, 'portal-switch-link is defined exactly once');
  assert.ok(!/\.gateway-tabs\{/.test(globals), 'dead .gateway-tabs removed');
  assert.ok(!/\.maintenance-card\{/.test(globals), 'dead .maintenance-card removed');
});

test('sidebar chrome uses consolidated CBC sidebar tokens', async (t) => {
  const studentV2 = read('components/student-v2.css');
  const teamWorkspace = read('components/team-workspace.css');
  for (const [file, css] of [['components/student-v2.css', studentV2], ['components/team-workspace.css', teamWorkspace]]) {
    assert.ok(css.includes('var(--cbc-sidebar-bg)'), `${file} uses --cbc-sidebar-bg`);
    assert.ok(css.includes('var(--cbc-sidebar-text)'), `${file} uses --cbc-sidebar-text`);
    assert.ok(css.includes('var(--cbc-sidebar-muted)'), `${file} uses --cbc-sidebar-muted`);
  }
});

test('no AI Slot references exist in application source', async (t) => {
  const dirs = ['app', 'components', 'lib', 'd1', 'public'];
  const offenders = [];
  function walk(dir) {
    for (const entry of readdirSync(new URL(dir, ROOT), {withFileTypes: true})) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) { walk(rel); continue; }
      if (!/\.(tsx?|jsx?|css|html|json|sql|md|txt|svg)$/.test(entry.name)) continue;
      const src = read(rel);
      if (/ai[\s_-]?slot/i.test(src)) offenders.push(rel);
    }
  }
  for (const dir of dirs) walk(dir);
  assert.deepEqual(offenders, [], `AI Slot references found: ${offenders.join(', ')}`);
});
