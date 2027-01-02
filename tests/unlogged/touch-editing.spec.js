import { test, expect } from '@playwright/test';
import { createCboard } from '../page-objects/cboard.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// Upgrading react-grid-layout has broken tile selection on touch screens before,
// and unit tests can't catch it.
test.describe('Cboard - Editing tiles by touch', () => {
  let tiles;

  test.beforeEach(async ({ page }) => {
    const cboard = createCboard(page);
    const skipTourButton = page.locator('[data-test-id="button-skip"]');

    // A new guest always gets one tour on arrival and another after unlocking.
    // Waiting for each keeps it from covering the buttons later.
    await page.goto('/board/root');
    await skipTourButton.click();
    // One action, because unlocking needs all four clicks in quick succession.
    await cboard.unlockButton.click({ clickCount: 4 });
    await cboard.continueEditingButton.click();
    await skipTourButton.click();
    await cboard.editBoardTilesButton.tap();

    // Only the movable grid has this class, not the fixed one.
    tiles = page.locator('.react-grid-item');
    await expect(tiles.first().locator('.CheckCircle')).toBeVisible();
  });

  const centerOf = ({ x, y, width, height }) => ({
    x: x + width / 2,
    y: y + height / 2
  });

  test('should select each tile that is tapped', async ({ page }) => {
    for (let i = 0; i < 3; i++) {
      const { x, y } = centerOf(await tiles.nth(i).boundingBox());
      await page.touchscreen.tap(x, y);
      await expect(tiles.nth(i).locator('.CheckCircle__icon')).toBeVisible();
    }
    await expect(page.locator('.CheckCircle__icon')).toHaveCount(3);
  });

  test('should move a tile that is dragged', async ({ page, browserName }) => {
    test.skip(
      browserName !== 'chromium',
      'Playwright can only drag by touch through the Chrome DevTools Protocol'
    );
    const yes = tiles.filter({ has: page.getByText('yes', { exact: true }) });
    const time = tiles.filter({ has: page.getByText('time', { exact: true }) });
    await expect(tiles.first()).toHaveText('yes');

    // "time" is right below "yes". Dragging up would scroll the board if the
    // grid didn't take over the touch.
    const start = centerOf(await time.boundingBox());
    const end = centerOf(await yes.boundingBox());

    const client = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints });
    const steps = 10;
    await touch('touchStart', [start]);
    for (let i = 1; i <= steps; i++) {
      const y = start.y + ((end.y - start.y) * i) / steps;
      await touch('touchMove', [{ x: start.x, y }]);
    }
    await touch('touchEnd', []);

    await expect(tiles.first()).toHaveText('time');
  });
});
