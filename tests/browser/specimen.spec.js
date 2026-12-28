const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.setViewportSize({ width: 320, height: 700 });
});

test('edits charts, preserves series and recovers from invalid input', async ({ page }) => {
  await page.goto('/docs/index.html');
  const input = page.locator('#expression');
  const preview = page.locator('#chart');
  await input.fill('{b:10,80,40}');
  await page.getByRole('button', { name: 'Sparkline' }).click();
  await expect(input).toHaveValue('{l:10,80,40}');
  await expect(preview).toHaveAccessibleName(/Sparkline.*10, 80, 40/);
  await page.getByRole('button', { name: 'Pie chart' }).click();
  await input.fill('{p:101}');
  await expect(preview).toBeHidden();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await input.fill('{p:45}');
  await expect(preview).toHaveAccessibleName(/45%/);
  await page.getByRole('button', { name: 'Bar chart' }).click();
  await expect(input).toHaveValue('{b:10,80,40}');
  await input.fill('{b:' + Array(20).fill(100).join(',') + '}');
  await expect(preview).toBeInViewport({ ratio: 0.99 });
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download font/ }).click();
  expect((await download).suggestedFilename()).toBe('Datatype.woff2');
});

test('font failure leaves the page readable', async ({ page }) => {
  await page.route('**/Datatype.woff2', route => route.abort());
  await page.goto('/docs/index.html');
  await expect(page.getByRole('status')).toContainText('could not load');
  await expect(page.locator('body')).toHaveCSS('opacity', '1');
  await expect(page.locator('.syntax-card').first()).toHaveCSS('opacity', '1');
});

test('the last column of the axes table is reachable on mobile', async ({ page }) => {
  await page.goto('/docs/integrations.html');
  const region = page.getByRole('region', { name: 'Variable font axes' });
  await region.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  const effect = region.getByRole('columnheader', { name: 'Effect' });
  await effect.scrollIntoViewIfNeeded();
  await expect(effect).toBeInViewport({ ratio: 0.99 });
});

test('keyboard editing, feedback and reset work together', async ({ page, browserName }) => {
  await page.goto('/docs/index.html');
  const input = page.getByRole('textbox', { name: /Edit the (numbers|percentage)/ });
  await input.focus();
  await input.fill('{p:73}');
  await expect(page.locator('#chartResult')).toHaveText('Pie chart, value is 73%');
  await expect(page.getByRole('button', { name: 'Pie chart' })).toHaveAttribute('aria-pressed', 'true');
  await input.fill('{p:103}');
  await expect(input).toHaveAccessibleDescription(/one number from 0 to 100/);
  // macOS WebKit uses Option-Tab to include buttons in keyboard navigation.
  const fullNavigation = browserName === 'webkit' && process.platform === 'darwin';
  await page.keyboard.press(fullNavigation ? 'Alt+Tab' : 'Tab');
  const reset = page.getByRole('button', { name: 'Reset current chart' });
  await expect(reset).toBeFocused();
  await expect(reset).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('{p:65}');
  await expect(input).toHaveAttribute('aria-invalid', 'false');
});

test('keyboard changes the variable font controls and theme', async ({ page }) => {
  await page.goto('/docs/index.html');
  const width = page.getByRole('slider', { name: 'Width' });
  const weight = page.getByRole('slider', { name: 'Weight' });
  await width.press('ArrowRight');
  await expect(width).toHaveValue('51');
  await weight.press('End');
  await expect(page.locator('#axesDemo')).toHaveCSS('font-weight', '900');
  await page.getByRole('combobox', { name: 'Size' }).selectOption('64');
  await expect(page.locator('#axesDemo')).toHaveCSS('font-size', '64px');
  const toggle = page.getByRole('button', { name: 'Toggle dark mode' });
  const pressed = await toggle.getAttribute('aria-pressed');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', String(pressed !== 'true'));
});

test('large preview charts stack without horizontal scrolling', async ({ page }) => {
  await page.goto('/docs/index.html');
  await page.evaluate(() => document.fonts.ready);
  await page.selectOption('#axesSizeSelect', '120');
  await page.press('#wdthSlider', 'End');
  const rows = page.locator('#axesDemo, .size-row .sample');
  expect(await rows.evaluateAll(groups => groups.every(group => group.scrollWidth <= group.clientWidth))).toBe(true);
  const charts = page.locator('#axesDemo > span');
  const boxes = await charts.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(4);
  for (const [index, box] of boxes.entries()) {
    expect(Math.abs(box.x + box.width / 2 - 160)).toBeLessThan(1);
    if (index) expect(box.top).toBeGreaterThan(boxes[index - 1].bottom);
  }
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.selectOption('#axesSizeSelect', '24');
  expect(await charts.evaluateAll(items => new Set(items.map(item => item.offsetTop)).size)).toBe(1);
});

for (const name of ['index', 'integrations']) {
  test('back to top restores heading focus on ' + name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/docs/' + name + '.html');
    const button = page.getByRole('button', { name: 'Back to top' });
    await expect(button).toBeHidden();
    await page.locator('footer').scrollIntoViewIfNeeded();
    await expect(button).toBeVisible();
    await button.press('Enter');
    await expect(page.locator('h1')).toBeFocused();
    await expect(button).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}

test('signed charts and progress share the preview font and keep separate values', async ({ page }) => {
  await page.goto('/docs/index.html');
  const input = page.locator('#expression');
  const preview = page.locator('#chart');
  await input.fill('{b:-100,-05,0,100}');
  await expect(preview).toHaveAccessibleName(/Bar chart.*-100, -5, 0, 100/);
  await page.getByRole('button', { name: 'Sparkline' }).click();
  await expect(preview).toHaveAccessibleName(/Sparkline.*-100, -5, 0, 100/);
  await page.getByRole('button', { name: 'Progress bar' }).click();
  for (const invalid of ['{h:-1}', '{h:00}', '{h:101}', '{h:1,2}']) {
    await input.fill(invalid);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
  }
  await input.fill('{h:73}');
  await expect(preview).toHaveAccessibleName('Progress bar, 73%');
  // A single progress glyph is narrower than one em. Raw syntax would be much wider.
  expect(await preview.evaluate(el => el.offsetWidth / parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(1);
  await page.getByRole('button', { name: 'Pie chart' }).click();
  await expect(input).toHaveValue('{p:65}');
  await page.getByRole('button', { name: 'Bar chart' }).click();
  await expect(input).toHaveValue('{b:-100,-05,0,100}');
  await page.getByRole('button', { name: 'Progress bar' }).click();
  await expect(input).toHaveValue('{h:73}');
});

test('the width control maps to the preview font axis and all sizes include progress', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/docs/index.html');
  await page.evaluate(() => document.fonts.ready);
  const chart = page.locator('#axesDemo > span').first();
  let previous = 0;
  for (const value of [0, 25, 50, 75, 100]) {
    await page.locator('#wdthSlider').fill(String(value));
    const { width } = await chart.boundingBox();
    expect(width).toBeGreaterThan(previous);
    previous = width;
  }
  await expect(page.locator('#sizeComparison').getByRole('img', { name: /Progress bar, 65%/ })).toHaveCount(6);
});

test('context examples show signed data and progress tied to the watchlist', async ({ page }) => {
  await page.goto('/docs/index.html#in-context');
  const section = page.locator('#in-context');
  await expect(section.getByRole('img', { name: /Monthly profit/ })).toHaveText('{b:-60,-25,15,35,50,85}');
  await expect(section.getByRole('img', { name: /Hourly water levels/ })).toHaveText('{l:-65,-40,-10,35,80,55,15}');
  await expect(section.locator('.job .progress')).toHaveText(['{h:100}', '{h:75}', '{h:25}']);
  const rows = section.locator('tbody tr');
  await expect(rows).toHaveCount(5);
  for (const row of await rows.all()) {
    const trend = await row.locator('.spark').textContent();
    const last = trend.slice(3, -1).split(',').pop();
    await expect(row.locator('.position .d')).toHaveText('{h:' + last + '}');
    await expect(row.locator('.position .d')).toHaveAccessibleName(new RegExp(last + '%'));
  }
});

test('animated table supports reduced motion, seeking and replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/index.html#animation');
  const demo = page.locator('#animation');
  const progress = demo.locator('.completion');
  const slider = demo.getByRole('slider');
  const button = demo.getByRole('button');
  await expect(demo.getByRole('table')).toBeInViewport();
  await expect(button).toHaveText('Play');
  await expect(progress).toHaveText('{h:0}');
  await slider.fill('8');
  await expect(progress).toHaveAccessibleName('Progress bar, 50%');
  await expect(demo.locator('tbody code').last()).toHaveText('{h:50}');
  await expect(demo.getByRole('img').nth(1)).toHaveAccessibleName(/-60 files/);
  await slider.fill('16');
  await expect(button).toHaveText('Replay');
  await button.click();
  await expect(button).toHaveText('Pause');
  await expect(progress).not.toHaveText('{h:100}');
  await expect(progress).not.toHaveText('{h:0}');
  await button.click();
  await expect(button).toHaveText('Play');
  await demo.locator('summary').click();
  await expect(demo.locator('pre').last()).toBeVisible();
});

test('the table starts automatically when it comes into view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/docs/index.html');
  const demo = page.locator('#animation');
  await expect(demo.locator('.completion')).toHaveText('{h:0}');
  await demo.locator('table').scrollIntoViewIfNeeded();
  await expect(demo.locator('.completion')).not.toHaveText('{h:0}');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(demo.getByRole('button')).toHaveText('Play');
});
