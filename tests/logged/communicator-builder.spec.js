import { test, expect } from '@playwright/test';
import { createCboard } from '../page-objects/cboard.js';

test.describe('Cboard - Communicator builder', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(
    ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
    'Changes the shared test account, so it runs on one desktop project only'
  );

  let page;
  let cboard;

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    cboard = createCboard(page);
    await cboard.goto();
    await cboard.loginWithTestCredentials();
  });

  test.afterAll(async () => {
    await page?.close();
  });

  test.beforeEach(async () => {
    await cboard.goto();
    await cboard.openCommunicatorDialog();
  });

  test('should copy a community board, show it and delete it', async () => {
    await cboard.navigateToPublicBoardsTab();
    const [title] = await cboard.getCommunicatorBoardTitles();
    await cboard.selectBoard(cboard.getCommunicatorBoardCard(title).first());
    await cboard.clickBoardAction('copy');
    await cboard.confirmCommunicatorAction();
    await expect(
      page.getByText('Board successfully added to your Communicator')
    ).toBeVisible({ timeout: 30000 });

    await cboard.goToCommunicatorSection('myBoards');
    await cboard.searchCommunicatorBoards(title);
    const copies = cboard.getCommunicatorBoardCard(title);
    await expect(copies.first()).toBeVisible();
    const copiesBeforeDelete = await copies.count();

    await cboard.selectBoard(copies.first());
    await cboard.clickBoardAction('show');
    await expect(cboard.communicatorDialog).toBeHidden();
    await expect(page).toHaveURL(/\/board\/[^/]+$/);
    await expect(page).not.toHaveURL(/\/board\/root$/);
    await page.getByRole('button', { name: 'Lock', exact: true }).click();
    await expect(cboard.boardTitle).toHaveText(title);

    await cboard.goto();
    await cboard.openCommunicatorDialog();
    await cboard.searchCommunicatorBoards(title);
    await cboard.selectBoard(copies.first());
    await cboard.clickBoardAction('delete');
    await cboard.confirmCommunicatorAction();
    await expect(page.getByText('Board was permanently deleted.')).toBeVisible({
      timeout: 30000
    });

    await cboard.goto();
    await cboard.openCommunicatorDialog();
    await cboard.searchCommunicatorBoards(title);
    await expect(copies).toHaveCount(copiesBeforeDelete - 1);
  });

  test('should keep the quick access order in the communicator bar', async () => {
    await cboard.goToCommunicatorSection('myCommunicator');
    const original = await cboard.getQuickAccessTitles();
    const index = original.findIndex(
      (title, i) => i > 0 && title !== original[i - 1]
    );
    expect(index).toBeGreaterThan(0);
    const moved = original[index];
    const reordered = [...original];
    reordered.splice(index - 1, 2, moved, original[index - 1]);

    await cboard.clickQuickAccessAction(moved, 'move-up');
    try {
      await expect.poll(() => cboard.getQuickAccessTitles()).toEqual(reordered);

      await cboard.goto();
      await cboard.unlockAsGuest();
      await cboard.dismissTourPopup();
      expect(await cboard.getCommunicatorBarBoardTitles()).toEqual(reordered);
    } finally {
      await cboard.goto();
      await cboard.openCommunicatorDialog();
      await cboard.goToCommunicatorSection('myCommunicator');
      await cboard.clickQuickAccessAction(moved, 'move-down');
      await expect.poll(() => cboard.getQuickAccessTitles()).toEqual(original);
    }
  });

  test('should land on the new root board after logging in again', async () => {
    await cboard.goToCommunicatorSection('myCommunicator');
    const titles = await cboard.getQuickAccessTitles();
    const rootRow = cboard.getQuickAccessRows().filter({ hasText: 'Root' });
    const rootTitle = await rootRow.locator('p[title]').getAttribute('title');
    const newRoot = titles.find((title) => title !== rootTitle);
    expect(newRoot).toBeTruthy();

    await cboard.clickQuickAccessAction(newRoot, 'set-root');
    try {
      await expect(cboard.getQuickAccessRow(newRoot)).toContainText('Root');

      await cboard.closeCommunicatorDialog();
      await cboard.performLogout();
      await cboard.loginWithTestCredentials();
      await expect(cboard.boardTitle).toHaveText(newRoot);
    } finally {
      await cboard.goto();
      await cboard.openCommunicatorDialog();
      await cboard.goToCommunicatorSection('myCommunicator');
      await cboard.clickQuickAccessAction(rootTitle, 'set-root');
      await expect(cboard.getQuickAccessRow(rootTitle)).toContainText('Root');
    }
  });
});
