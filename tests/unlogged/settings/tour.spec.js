import { test, expect } from '@playwright/test';

test('the Settings tour points at Export in a scrolling dialog', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/settings');

  const next = page.locator('[data-test-id="button-primary"]');
  await next.click(); // Language
  await next.click(); // Speech
  await next.click(); // Export

  const row = page.locator('a[href="/settings/export"]');
  const spotlight = page.locator('[data-test-id="spotlight"]');
  const arrow = page.locator('.__floater__arrow svg');
  await expect(async () => {
    const target = await row.boundingBox();
    const spot = await spotlight.boundingBox();
    const tip = await arrow.boundingBox();

    expect(Math.abs(spot.y - target.y)).toBeLessThan(5);
    expect(Math.abs(spot.x - target.x)).toBeLessThan(5);
    expect(tip.x).toBeGreaterThanOrEqual(target.x);
    expect(tip.x + tip.width).toBeLessThanOrEqual(target.x + target.width);
    const above = Math.abs(tip.y + tip.height - target.y);
    const below = Math.abs(tip.y - (target.y + target.height));
    expect(Math.min(above, below)).toBeLessThan(5);
  }).toPass({ timeout: 5000 });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(row).toBeInViewport({ ratio: 1 });
  await expect(spotlight).toBeInViewport({ ratio: 1 });
});
