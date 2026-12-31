import { test, expect } from '@playwright/test';

test.describe('Fin-Analiz Terminal Critical E2E Flows', () => {
  test('1. Home cockpit (/) loads cleanly with zero uncaught errors and zero horizontal overflow', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflow).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });

  test('2. Radar portal (/simply) loads cleanly with zero uncaught errors and zero horizontal overflow', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const response = await page.goto('/simply', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflow).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });

  test('3. Malformed percent-encoded ticker URL (/analysis/%E0%A4%A) does not throw 500', async ({ page }) => {
    const response = await page.goto('/analysis/%E0%A4%A', { waitUntil: 'domcontentloaded' });
    expect(response).not.toBeNull();
    expect(response!.status()).toBeLessThan(500);
    await expect(page.locator('body')).toBeVisible();
  });

  test('4. Unknown route renders custom institutional 404 boundary page', async ({ page }) => {
    const response = await page.goto('/bu-sayfa-kesinlikle-yok-e2e', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(404);
    await expect(page.getByText('404 • BULUNAMADI')).toBeVisible();
  });

  test('5. Security API endpoints enforce fail-closed cron auth and stateless session contract', async ({ request }) => {
    const cronRes = await request.get('/api/cron/sync-market');
    expect(cronRes.status()).toBe(401);

    const sessionRes = await request.get('/api/auth/session');
    expect(sessionRes.status()).toBe(200);
    const sessionJson = await sessionRes.json();
    expect(sessionJson).toEqual({ authenticated: false, user: null });
  });

  test('6. Interactive Portföyüm & Model Portföy navigation renders cleanly with zero errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const portBtn = page.locator('button:visible', { hasText: 'Portföy' }).first();
    await expect(portBtn).toBeVisible();
    await portBtn.click();

    // Üyelere özel erişim kapısı çıkarsa Hızlı Demo Girişi (Misafir) ile devam et
    const demoBtn = page.getByRole('button', { name: /Hızlı Demo Girişi/i });
    if (await demoBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await demoBtn.click();
    }

    const modelBtn = page.locator('button:visible', { hasText: 'Model Portföy' }).first();
    await expect(modelBtn).toBeVisible({ timeout: 10000 });
    await modelBtn.click();

    await expect(page.getByTestId('fv-portfolio-architect')).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflow).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });

  test('7. US Market screener (/us) loads cleanly with zero uncaught errors and zero horizontal overflow', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const response = await page.goto('/us', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflow).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });

  test('8. Core JSON API endpoints (/api/reports, /api/us/reports) never return 500', async ({ request }) => {
    const trRes = await request.get('/api/reports');
    expect(trRes.status()).toBeLessThan(500);

    const usRes = await request.get('/api/us/reports');
    expect(usRes.status()).toBeLessThan(500);
  });
});
