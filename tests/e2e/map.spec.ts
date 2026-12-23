import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('markers open popups that link to the homepage', async ({ page }) => {
  await page.goto('/de/map');
  const marker = page.locator('.sih-map-marker').first();
  await expect(marker).toBeVisible();
  // Markers can overlap; any of them opens a popup.
  await marker.click({ force: true });
  const link = page.locator('.custom-popup-content a').first();
  await expect(link).toHaveAttribute('href', /^\/de\/\?event=\d+(,\d+)*$/);
});

test('popups list every event once and link to all of its entries', async ({ page }) => {
  await page.goto('/de/map');
  const locations: { events: { eventIds: string[]; type: string; title: string; organizers: string }[] }[] =
    JSON.parse((await page.locator('#map-data').textContent()) ?? '[]');
  for (const { events } of locations) {
    const keys = events.map((e) => [e.type, e.title, e.organizers].join('|'));
    expect(new Set(keys).size).toBe(keys.length);
  }

  const split = locations.flatMap((l) => l.events).find((e) => e.type !== 'class' && e.eventIds.length > 1);
  test.skip(!split, 'no event stored as several entries');
  await page.goto(`/de?event=${split!.eventIds.join(',')}`);
  const shown = await page
    .locator('[data-entry]:not([hidden])')
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.eventId!));
  expect([...new Set(shown)].sort()).toEqual([...split!.eventIds].sort());
});

test('day filter hides markers without events that day', async ({ page }) => {
  await page.goto('/de/map');
  await expect(page.locator('.sih-map-marker').first()).toBeVisible();
  const all = await page.locator('.sih-map-marker').count();

  for (const day of ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']) {
    await page.click(`.filter-btn[data-day="${day}"]`);
    await expect(page.locator(`.filter-btn[data-day="${day}"]`)).toHaveAttribute('aria-pressed', 'true');
    expect(await page.locator('.sih-map-marker').count()).toBeLessThanOrEqual(all);
  }
  await page.click('[data-day-clear]');
  await expect(page.locator('[data-day-clear]')).toBeHidden();
  await expect(page.locator('[data-day][aria-pressed="true"]')).toHaveCount(0);
  expect(await page.locator('.sih-map-marker').count()).toBe(all);
});

test('exactly one offer is selected and brings its own filters', async ({ page }) => {
  const selected = () =>
    page
      .locator('[data-offer][aria-pressed="true"]')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.offer));
  const visibleKeys = () =>
    page
      .locator('[data-filter]:visible')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.filter!));
  const count = page.locator('[data-map-filter-count-desktop]');

  await page.goto('/de/map');
  await expect(page.locator('[data-offer]')).toHaveCount(3);
  expect(await selected()).toEqual(['socials']);
  expect(await visibleKeys()).toEqual(['tempo:slow', 'tempo:mid', 'tempo:fast', 'live']);
  await page.click('[data-filter="live"]');
  await expect(count).toHaveText('1');

  await page.click('[data-offer="events"]');
  expect(await selected()).toEqual(['events']);
  expect(await visibleKeys()).toEqual(['category:festival', 'category:workshop', 'category:other']);
  await expect(count).toHaveText('');

  // Every offer keeps its selection; its × clears it.
  await page.click('[data-offer="socials"]');
  await expect(page.locator('[data-filter="live"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-filter-clear]:visible').click();
  await expect(count).toHaveText('');
  await expect(page.locator('[data-filter-clear]:visible')).toHaveCount(0);

  await page.goto('/de/map?angebot=tanzschulen');
  expect(await selected()).toEqual(['tanzschulen']);
  expect((await visibleKeys())[0]).toBe('beginner');
});

test('mobile drawer toggles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/de/map');
  const toggle = page.locator('.mobile-filter-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  // The drawer spans the whole width and sits on the bottom edge.
  await expect
    .poll(() =>
      page.locator('#map-filter-panel').evaluate((el) => {
        const { left, right, bottom } = el.getBoundingClientRect();
        return [left, right, bottom].map(Math.round);
      }),
    )
    .toEqual([0, 390, 800]);
  await page.click('.close-filter-btn');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
