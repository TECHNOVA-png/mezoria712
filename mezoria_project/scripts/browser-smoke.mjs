import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:net';

const portProbe = createServer();
await new Promise((resolve, reject) => {
  portProbe.once('error', reject);
  portProbe.listen(0, '127.0.0.1', resolve);
});
const port = portProbe.address().port;
await new Promise((resolve, reject) => portProbe.close(error => error ? reject(error) : resolve()));
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, NO_COLOR: '1' },
});
let serverOutput = '';
for (const stream of [server.stdout, server.stderr]) {
  stream.setEncoding('utf8');
  stream.on('data', chunk => { serverOutput = `${serverOutput}${chunk}`.slice(-6000); });
}
let browser;

async function dismissCookieConsent(page) {
  const rejectOptional = page.getByRole('button', { name: 'Reject optional', exact: true });
  if (await rejectOptional.count()) await rejectOptional.click();
}

const routes = [
  '/', '/shop', '/academy', '/services', '/blog', '/affiliate', '/community',
  '/projects', '/work-with-us', '/contact', '/login', '/register',
  '/forgot-password', '/cart', '/checkout', '/dashboard', '/downloads',
  '/orders', '/membership', '/notifications', '/profile', '/settings',
  '/support', '/my-services', '/admin', '/shipping', '/privacy', '/terms',
  '/refund', '/cookies', '/__browser_404_probe__',
];

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Vite preview exited: ${server.exitCode}. Output: ${serverOutput}`);
    try {
      const response = await fetch(origin);
      if (response.ok) { ready = true; break; }
    } catch { /* Wait for Vite to start. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.ok(ready, 'Vite preview did not start within 20 seconds');
  browser = await chromium.launch({ headless: true });
  const failures = [];

  for (const route of routes) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', error => failures.push(`${route}: ${error.message}`));
    const response = await page.goto(new URL(route, origin).href, { waitUntil: 'networkidle', timeout: 30000 });
    assert.equal(response?.status(), 200, `${route} did not return HTTP 200`);
    await page.locator('#main-content').waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('#main-content').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('.site-header').count(), 1, `${route} is missing the site header`);
    assert.equal(await page.locator('.site-footer').count(), 1, `${route} is missing the site footer`);
    if (route === '/__browser_404_probe__') {
      assert.match(await page.locator('#main-content').innerText(), /page not found/i, 'Unknown routes must render the not-found experience instead of a blank page');
    }
    await page.close();
  }

  const shopExperience = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  shopExperience.on('pageerror', error => failures.push(`shop interactions: ${error.message}`));
  await shopExperience.goto(new URL('/shop', origin).href, { waitUntil: 'networkidle', timeout: 30000 });
  await dismissCookieConsent(shopExperience);
  const shopSearch = shopExperience.getByRole('textbox', { name: 'Search products' });
  assert.equal(await shopSearch.count(), 1, 'Shop must expose an accessible product search');
  await shopSearch.fill('mezoria browser audit query');
  await shopExperience.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'mezoria browser audit query');
  assert.equal(await shopExperience.getByRole('button', { name: 'Clear all filters' }).count(), 1, 'Active search must expose a clear-all recovery action');
  await shopExperience.getByRole('button', { name: 'Hoodies', exact: true }).click();
  await shopExperience.waitForFunction(() => new URL(location.href).searchParams.get('type') === 'physical');
  await shopExperience.getByRole('button', { name: 'Digital', exact: true }).click();
  await shopExperience.waitForFunction(() => new URL(location.href).searchParams.get('type') === 'digital');
  await shopExperience.getByRole('button', { name: 'Everything', exact: true }).click();
  await shopExperience.getByLabel('Sort products').selectOption('price-low');
  await shopExperience.waitForFunction(() => new URL(location.href).searchParams.get('sort') === 'price-low');
  await shopExperience.getByRole('button', { name: 'Clear all filters' }).click();
  await shopExperience.waitForFunction(() => !new URL(location.href).searchParams.has('q') && !new URL(location.href).searchParams.has('type') && !new URL(location.href).searchParams.has('sort'));
  assert.equal(await shopSearch.inputValue(), '', 'Clearing filters must reset the visible search input');
  await shopExperience.close();

  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => failures.push(`viewport ${viewport.width}: ${error.message}`));
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 30000 });
    await dismissCookieConsent(page);
    const shopPage = await browser.newPage({ viewport });
    shopPage.on('pageerror', error => failures.push(`shop viewport ${viewport.width}: ${error.message}`));
    await shopPage.goto(new URL('/shop', origin).href, { waitUntil: 'networkidle', timeout: 30000 });
    const shopDimensions = await shopPage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    assert.ok(shopDimensions.content <= shopDimensions.viewport + 1, `Shop horizontal overflow at ${viewport.width}px: ${JSON.stringify(shopDimensions)}`);
    await shopPage.close();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    assert.ok(dimensions.content <= dimensions.viewport + 1, `Horizontal overflow at ${viewport.width}px: ${JSON.stringify(dimensions)}`);
    if (viewport.width < 800) {
      const open = page.getByRole('button', { name: 'Open menu' });
      await open.click();
      await page.getByRole('navigation', { name: 'Mobile navigation' }).waitFor({ state: 'visible' });
      assert.equal(await page.locator('.site-header .mobile-menu-toggle').getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('button', { name: 'Open menu' }).getAttribute('aria-expanded'), 'false');
      const drawer = page.locator('.mobile-drawer');
      assert.equal(await drawer.getAttribute('aria-hidden'), 'true');
      assert.equal(await drawer.evaluate(element => element.inert), true, 'Closed mobile drawer must be inert');
      assert.equal(await page.locator('.site-header .mobile-menu-toggle').getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('mobile-menu-toggle')), true, 'Escape should leave focus on the menu toggle');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.closest('.mobile-drawer') !== null), false, 'Tab must not move focus into a closed mobile drawer');
    }
    await page.close();
  }

  const consentTest = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  consentTest.on('pageerror', error => failures.push(`cookie consent: ${error.message}`));
  await consentTest.goto(origin, { waitUntil: 'networkidle' });
  const consentDialog = consentTest.getByRole('dialog', { name: /A little choice goes a long way/i });
  await consentDialog.waitFor({ state: 'visible' });
  await consentTest.getByRole('button', { name: 'Reject optional', exact: true }).click();
  await consentDialog.waitFor({ state: 'hidden' });
  const storedConsent = await consentTest.evaluate(() => JSON.parse(localStorage.getItem('mezoria_cookie_preferences_v1') || 'null'));
  assert.equal(storedConsent?.essential, true, 'Essential storage must remain active');
  assert.equal(storedConsent?.analytics, false, 'Rejecting optional consent must disable analytics');
  assert.equal(storedConsent?.marketing, false, 'Rejecting optional consent must disable marketing');
  await consentTest.getByRole('button', { name: 'Cookie settings' }).click();
  await consentTest.getByRole('dialog', { name: /Your preferences/i }).waitFor({ state: 'visible' });
  await consentTest.getByLabel('Analytics').check();
  await consentTest.getByLabel('Marketing').check();
  await consentTest.getByRole('button', { name: 'Save choices', exact: true }).click();
  const customizedConsent = await consentTest.evaluate(() => JSON.parse(localStorage.getItem('mezoria_cookie_preferences_v1') || 'null'));
  assert.equal(customizedConsent?.analytics, true, 'Customized analytics choice must persist');
  assert.equal(customizedConsent?.marketing, true, 'Customized marketing choice must persist');
  await consentTest.getByRole('button', { name: 'Cookie settings' }).click();
  await consentTest.getByRole('dialog', { name: /Your preferences/i }).waitFor({ state: 'visible' });
  await consentTest.getByRole('button', { name: 'Consent history', exact: true }).click();
  await consentTest.getByRole('dialog', { name: /Your consent history/i }).waitFor({ state: 'visible' });
  await consentTest.getByRole('button', { name: 'Withdraw optional consent', exact: true }).click();
  const withdrawnConsent = await consentTest.evaluate(() => JSON.parse(localStorage.getItem('mezoria_cookie_preferences_v1') || 'null'));
  assert.equal(withdrawnConsent?.analytics, false, 'Withdrawing consent must disable analytics');
  assert.equal(withdrawnConsent?.marketing, false, 'Withdrawing consent must disable marketing');
  await consentTest.close();

  const accessibility = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  accessibility.on('pageerror', error => failures.push(`accessibility: ${error.message}`));
  await accessibility.addInitScript(() => {
    localStorage.setItem('mezoria_cookie_preferences_v1', JSON.stringify({
      essential: true, analytics: false, marketing: false,
      savedAt: new Date().toISOString(), version: 1
    }));
  });
  await accessibility.goto(origin, { waitUntil: 'networkidle' });
  await accessibility.keyboard.press('Tab');
  assert.equal(await accessibility.evaluate(() => document.activeElement?.classList.contains('skip-link')), true, 'Skip link must be the first keyboard focus target');
  await accessibility.keyboard.press('Enter');
  assert.equal(await accessibility.evaluate(() => document.activeElement?.id), 'main-content', 'Skip link must move focus to main content');
  await accessibility.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionDuration = await accessibility.locator('.skip-link').evaluate(element => getComputedStyle(element).transitionDuration.split(',')[0].trim());
  assert.ok(Number.parseFloat(reducedMotionDuration) <= 0.0001, `Skip link transition must be effectively disabled for reduced motion (received ${reducedMotionDuration})`);
  await accessibility.close();

  const auth = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  auth.on('pageerror', error => failures.push(`auth: ${error.message}`));
  await auth.goto(new URL('/login', origin).href, { waitUntil: 'networkidle' });
  await dismissCookieConsent(auth);
  const loginEmail = auth.getByLabel('Email address', { exact: true });
  const loginPassword = auth.getByLabel('Password', { exact: true });
  assert.equal(await loginEmail.getAttribute('type'), 'email', 'Login email must use native email input validation');
  assert.equal(await loginEmail.evaluate(element => element.required), true, 'Login email must be required');
  assert.equal(await loginPassword.evaluate(element => element.required), true, 'Login password must be required');
  assert.equal(await loginPassword.evaluate(element => element.minLength), 8, 'Login password must enforce the minimum length');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), false, 'Empty login form must fail native validation');
  await loginEmail.fill('qa@example.invalid');
  await loginPassword.fill('short');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), false, 'Short login password must fail native minimum-length validation');
  await loginPassword.fill('not-a-real-password');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), true, 'Valid login fields must pass native validation');
  assert.equal(await auth.getByRole('button', { name: 'Sign in', exact: true }).isEnabled(), true);
  await auth.goto(new URL('/register', origin).href, { waitUntil: 'networkidle' });
  const registerName = auth.getByLabel('Full name');
  assert.equal(await registerName.count(), 1);
  await registerName.fill('MÉZORIA QA');
  const registerEmail = auth.getByLabel('Email address', { exact: true });
  assert.equal(await registerEmail.getAttribute('type'), 'email');
  assert.equal(await registerEmail.evaluate(element => element.required), true, 'Registration email must be required');
  const registerPassword = auth.getByLabel('Password', { exact: true });
  assert.equal(await registerPassword.evaluate(element => element.minLength), 8, 'Registration password must enforce the minimum length');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), false, 'Empty registration form must fail native validation');
  await registerEmail.fill('qa@example.invalid');
  await registerPassword.fill('short');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), false, 'Short registration password must fail native minimum-length validation');
  await registerPassword.fill('not-a-real-password');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), true, 'Valid registration fields must pass native validation');
  await auth.goto(new URL('/forgot-password', origin).href, { waitUntil: 'networkidle' });
  const resetEmail = auth.getByLabel('Email address', { exact: true });
  assert.equal(await resetEmail.getAttribute('type'), 'email');
  assert.equal(await resetEmail.evaluate(element => element.required), true, 'Password reset email must be required');
  assert.equal(await auth.getByLabel('Password', { exact: true }).count(), 0, 'Password reset must not request a password before the reset link is used');
  assert.equal(await auth.locator('form').first().evaluate(form => form.checkValidity()), false, 'Empty password reset form must fail native validation');
  await auth.close();

  const contact = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  contact.on('pageerror', error => failures.push(`contact: ${error.message}`));
  await contact.goto(new URL('/contact', origin).href, { waitUntil: 'networkidle' });
  await dismissCookieConsent(contact);
  const contactName = contact.getByLabel('Your name');
  const contactEmail = contact.getByLabel('Email address');
  const contactMessage = contact.getByLabel('Your message');
  assert.equal(await contact.locator('form').first().evaluate(form => form.checkValidity()), false, 'Empty contact form must fail native validation');
  await contactName.fill('MÉZORIA QA');
  await contactEmail.fill('qa@example.invalid');
  await contactMessage.fill('short');
  assert.equal(await contact.locator('form').first().evaluate(form => form.checkValidity()), false, 'Short contact message must fail minimum-length validation with all other fields valid');
  await contactMessage.fill('This is a sufficiently long QA message.');
  await contactEmail.fill('not-an-email');
  assert.equal(await contact.locator('form').first().evaluate(form => form.checkValidity()), false, 'Invalid contact email must fail native validation with other fields valid');
  await contactEmail.fill('qa@example.invalid');
  assert.equal(await contact.locator('form').first().evaluate(form => form.checkValidity()), true, 'Valid contact fields must pass native validation');
  await contact.close();

  assert.deepEqual(failures, [], `Uncaught browser errors: ${failures.join(' | ')}`);
  console.log(`Playwright browser smoke passed: ${routes.length} routes, 4 responsive viewports, mobile drawer inert/keyboard behavior, skip-link focus, reduced-motion preference and auth and contact form native required/email validation.`);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
