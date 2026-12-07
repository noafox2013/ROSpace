import { expect, test } from '@playwright/test';

test('the main menu plays the gameplay trailer and returns focus when it closes', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 680 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    localStorage.setItem('rust-mesa-language', 'de');
  });
  const videoRequests = [];
  page.on('request', request => {
    if (request.url().endsWith('/gameplay-trailer.mp4')) videoRequests.push(request.url());
  });
  await page.goto('http://127.0.0.1:5173/');
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 60000 });
  const button = page.getByRole('button', { name: 'Gameplay-Trailer' });
  expect(videoRequests).toHaveLength(0);

  await button.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Gameplay-Trailer' });
  const video = page.locator('#gameplay-trailer');
  await expect(dialog).toBeVisible();
  await expect.poll(() => video.evaluate(element => element.duration)).toBeGreaterThan(40);
  await expect.poll(() => video.evaluate(element => [element.videoWidth, element.videoHeight])).toEqual([1280, 720]);
  await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThan(0);
  await expect.poll(() => video.evaluate(element => element.getVideoPlaybackQuality().totalVideoFrames)).toBeGreaterThan(0);
  const bounds = await dialog.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(680);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await expect.poll(() => video.evaluate(element => [element.paused, element.currentTime])).toEqual([true, 0]);
  await expect(page.locator('#start-button')).toBeVisible();
  await button.click();
  await dialog.getByRole('button', { name: 'Schliessen' }).click();
  await expect(dialog).toBeHidden();
});
