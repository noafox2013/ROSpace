import { expect, test } from '@playwright/test';

test('online explorers see each other move and disappear on disconnect', async ({ browser }) => {
  test.skip(process.env.ROSPACE_TEST_ONLINE !== '1', 'Requires Vite and the local Firebase emulators');
  test.setTimeout(180000);
  const errors = [];
  async function explorer() {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      HTMLCanvasElement.prototype.requestPointerLock = async () => {};
    });
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: await response.text() + `
        window.onlineTest = {
          tick() {
            updateOnlineExplorer(0.04);
            return {
              local: ship.position.toArray(),
              remote: splitScreenPartner.avatar.visible ? splitScreenPartner.avatar.position.toArray() : null,
              split: isSplitScreenActive(),
            };
          },
          walk() {
            for (let frame = 0; frame < 20; frame++) updateGame(0.04);
            return this.tick().local;
          },
        };
      ` });
    });
    return page;
  }

  const host = await explorer();
  const guest = await explorer();
  try {
    const tick = page => page.evaluate(() => window.onlineTest.tick());
    const waitForRemote = (observer, sender, position) => expect.poll(async () => {
      await tick(sender);
      const { remote } = await tick(observer);
      return remote ? Math.hypot(...remote.map((coordinate, i) => coordinate - position[i])) : Infinity;
    }, { timeout: 12000 }).toBeLessThan(0.15);

    await host.goto('http://127.0.0.1:5173/');
    await host.locator('#online-play').click();
    await host.locator('#online-name').fill('Ada');
    await host.locator('#online-create').click();
    await host.locator('#online-enter').click({ timeout: 45000 });
    const link = await host.locator('#online-invite').inputValue();
    expect(link).toMatch(/#room=[a-f0-9]{24}$/);

    await guest.goto(link);
    await guest.locator('#online-name').fill('Eli');
    await guest.locator('#online-join').click();
    await guest.locator('#online-enter').click({ timeout: 45000 });
    await expect(host.locator('#online-status')).toContainText('Eli');
    await expect(guest.locator('#online-status')).toContainText('Ada');
    const firstHost = await tick(host);
    const firstGuest = await tick(guest);
    expect(firstHost.split || firstGuest.split).toBe(false);
    await waitForRemote(host, guest, firstGuest.local);
    await waitForRemote(guest, host, firstHost.local);

    for (const [walker, observer] of [[guest, host], [host, guest]]) {
      await walker.bringToFront();
      const before = (await tick(walker)).local;
      await walker.keyboard.down('w');
      const after = await walker.evaluate(() => window.onlineTest.walk());
      await walker.keyboard.up('w');
      expect(Math.hypot(...after.map((coordinate, i) => coordinate - before[i]))).toBeGreaterThan(1);
      await waitForRemote(observer, walker, after);
    }

    await guest.close();
    await expect.poll(async () => (await tick(host)).remote, { timeout: 15000 }).toBe(null);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([guest.close(), host.close()]);
  }
});
