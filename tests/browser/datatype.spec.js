const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/fixture.html');
  await expect(page.locator('html')).toHaveAttribute('data-fonts', 'ready');
});

test('loads the Datatype variable font', async ({ page }) => {
  const fontLoaded = await page.evaluate(
    () => document.fonts.check('80px "Datatype"')
  );

  expect(fontLoaded).toBe(true);
  await expect(page.locator('#bar')).toHaveCSS('font-family', /Datatype/);
});

for (const chart of ['bar', 'bar-negative', 'spark', 'spark-negative', 'pie']) {
  test(`${chart} syntax is substituted by OpenType features`, async ({ page }) => {
    const renderedWidth = await page.locator(`#${chart}`).evaluate(
      element => element.getBoundingClientRect().width
    );
    const literalWidth = await page.locator(`#${chart}-raw`).evaluate(
      element => element.getBoundingClientRect().width
    );

    expect(renderedWidth).toBeGreaterThan(0);
    expect(renderedWidth).toBeLessThan(literalWidth * 0.75);
  });
}

test('signed bars visibly cross the zero baseline', async ({ page }) => {
  // Read the actual DOM rendering, including CSS and the browser's font shaper.
  const png = await page.locator('#bar-negative').screenshot({ scale: 'css' });
  const bars = await page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { width, height } = canvas;
    const { data: pixels } = ctx.getImageData(0, 0, width, height);
    // Sample through each bar's centre, excluding the gaps and end padding.
    return [0.15, 0.5, 0.85].map(fraction => {
      const x = Math.floor(fraction * width);
      const rows = [];
      for (let y = 0; y < height; y++) {
        if (pixels[4 * (y * width + x)] < 128) rows.push(y / height);
      }
      return rows;
    });
  }, png.toString('base64'));

  const [negative, zero, positive] = bars;
  expect(zero).toHaveLength(0);
  expect(negative.length).toBeGreaterThan(25);
  expect(positive.length).toBeGreaterThan(25);
  // Image coordinates increase downwards. Both bars meet near the midpoint.
  expect(negative[0]).toBeGreaterThan(0.4);
  expect(negative.at(-1)).toBeGreaterThan(0.75);
  expect(positive[0]).toBeLessThan(0.25);
  expect(positive.at(-1)).toBeLessThan(0.6);
  expect(Math.abs(negative[0] - positive.at(-1))).toBeLessThan(0.03);
});

test('width axis changes chart spacing', async ({ page }) => {
  const narrowWidth = await page.locator('#bar-narrow').evaluate(
    element => element.getBoundingClientRect().width
  );
  const wideWidth = await page.locator('#bar-wide').evaluate(
    element => element.getBoundingClientRect().width
  );

  expect(wideWidth).toBeGreaterThan(narrowWidth * 2);
});

test('weight axis visibly changes chart rendering', async ({ page }) => {
  const thin = await page.locator('#bar-thin').screenshot();
  const black = await page.locator('#bar-black').screenshot();

  expect(thin.equals(black)).toBe(false);
});

test('different pie values visibly produce different glyphs', async ({ page }) => {
  const quarter = await page.locator('#pie-25').screenshot();
  const threeQuarters = await page.locator('#pie-75').screenshot();

  expect(quarter.equals(threeQuarters)).toBe(false);
});

test('pie chart substitutes when standard ligatures (liga) are disabled', async ({ page }) => {
  const caltOnlyWidth = await page.locator('#pie-calt-only').evaluate(
    element => element.getBoundingClientRect().width
  );
  const literalWidth = await page.locator('#pie-raw').evaluate(
    element => element.getBoundingClientRect().width
  );

  expect(caltOnlyWidth).toBeGreaterThan(0);
  expect(caltOnlyWidth).toBeLessThan(literalWidth * 0.75);
});
