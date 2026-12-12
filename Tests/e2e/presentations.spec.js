/** Optional Playwright coverage for native-dialog presentation interactions. */

import { test, expect } from '@playwright/test';

test.describe('Presentations', () => {
  test('traps interaction in nested dialogs, restores focus and scroll, and activates native controls by keyboard', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      const { App, State, VStack, Button, Toggle } = await import('/src/index.js');
      const outer = new State(false);
      const inner = new State(false);
      const enabled = new State(false);
      const host = document.createElement('div');
      document.body.appendChild(host);
      window.__presentationApp = App(() => VStack(
        Button('Open sheet', () => { outer.value = true; }),
        Toggle('Airplane Mode', enabled.binding)
      ).sheet(outer.binding, () => VStack(
        Button('Open nested dialog', () => { inner.value = true; })
          .confirmationDialog('Discard changes?', inner.binding),
        Button('Close sheet', () => { outer.value = false; })
      ))).mount(host);
    });

    const switchControl = page.getByRole('switch', { name: 'Airplane Mode' });
    await switchControl.focus();
    await page.keyboard.press('Space');
    await expect(switchControl).toHaveAttribute('aria-checked', 'true');

    const presenter = page.getByRole('button', { name: 'Open sheet' });
    await presenter.focus();
    await page.keyboard.press('Enter');
    const sheet = page.locator('dialog[data-view="Sheet"]');
    await expect(sheet).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    await expect(page.getByRole('button', { name: 'Open nested dialog' })).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Close sheet' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Open nested dialog' })).toBeFocused();
    await page.keyboard.press('Enter');
    const nested = page.locator('dialog[data-view="ConfirmationDialog"]');
    await expect(nested).toBeVisible();
    await expect(page.getByRole('button', { name: 'OK' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(nested).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
    await expect(presenter).toBeFocused();

    await page.evaluate(() => window.__presentationApp.unmount());
  });
});
