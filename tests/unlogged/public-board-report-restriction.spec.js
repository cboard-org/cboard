import { test, expect } from '@playwright/test';
import { createCboard } from '../page-objects/cboard.js';

test.describe('Cboard - Public Board Report Restriction for Unauthenticated Users', () => {
  let cboard;
  test.beforeEach(async ({ page }) => {
    cboard = createCboard(page);
    await cboard.goto();
    await cboard.openCommunicatorDialog();
    await cboard.navigateToPublicBoardsTab();
  });
  test('should prevent unauthenticated users from reporting public boards', async () => {
    await cboard.selectBoard(cboard.getPublicBoardItems().first());
    const reportButton = cboard.getReportButton();
    await expect(reportButton).toBeVisible();
    await expect(reportButton).toBeDisabled();
    await expect(reportButton.click({ timeout: 1000 })).rejects.toThrow();
    await expect(cboard.getReportDialog()).not.toBeVisible();
  });
  test('should show disabled report buttons for all public boards', async ({
    page
  }) => {
    const boardItems = cboard.getPublicBoardItems();
    const boardCount = await boardItems.count();
    expect(boardCount).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(boardCount, 3); i++) {
      await cboard.selectBoard(boardItems.nth(i));
      const reportButton = cboard.getReportButton();
      await expect(reportButton).toBeVisible();
      await expect(reportButton).toBeDisabled();
      await page.keyboard.press('Escape');
    }
  });
  test('should prevent access to report functionality through keyboard navigation', async ({
    page
  }) => {
    await cboard.selectBoard(cboard.getPublicBoardItems().first());
    const reportButton = cboard.getReportButton();
    await expect(reportButton).toBeDisabled();
    await reportButton.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await expect(cboard.getReportDialog()).not.toBeVisible();
  });
  test('should have proper accessibility attributes for disabled report buttons', async () => {
    await cboard.selectBoard(cboard.getPublicBoardItems().first());
    const reportButton = cboard.getReportButton();
    await expect(reportButton).toHaveAccessibleName('Report this Board');
    await expect(reportButton).toBeDisabled();
    await expect(reportButton).toHaveClass(/Mui-disabled/);
  });
});
