const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.goto('/docs/index.html');
  await expect(page.locator('body')).toHaveClass(/fonts-loaded/);
});

test('the entire 0–100 width slider changes the specimen', async ({ page }) => {
  const slider = page.locator('#wdthSlider');
  const demo = page.locator('#axesDemo');
  await expect(slider).toHaveValue('50');
  await expect(demo).toHaveCSS('font-stretch', '100%');

  let previousWidth = 0;
  for (const value of [0, 25, 50, 75, 100]) {
    await slider.fill(String(value));
    await expect(page.locator('#wdthVal')).toHaveText(String(value));
    await expect(demo).toHaveCSS('font-stretch', `${value + 50}%`);
    const width = await demo.evaluate(element => {
      // Measure the charts, since the demo container has a fixed width.
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().width;
    });
    expect(width).toBeGreaterThan(previousWidth);
    previousWidth = width;
  }
});

test('size comparison repeats the accessible charts at each labeled size', async ({ page }) => {
  const rows = page.locator('#sizeComparison .size-row');
  const sizes = ['14px', '18px', '24px', '36px', '48px', '64px'];
  await expect(rows.locator('.sz')).toHaveText(sizes);

  for (const [index, size] of sizes.entries()) {
    const sample = rows.nth(index).getByRole('img');
    await expect(sample).toHaveCSS('font-size', size);
    await expect(sample).toHaveText('{b:30,70,20,90} {l:20,50,30,80,10} {p:65} {h:65}');
    await expect(sample).toHaveAccessibleName(/Bar chart.*Sparkline.*Pie chart.*Progress bar, 65%/);
  }
});
