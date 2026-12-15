import { test, expect } from "./fixtures";
import { mockNative } from "./mock-native";

for (const [index, art] of ["court", "bend", "rivals", "gambit"].entries()) {
  const appearance = index % 2 ? "dark" : "light";
  const platform = index < 2 ? "android" : "ios";
  const fail = index === 1 || index === 2;
  test(`${platform} ${appearance} launch shows ${art} then ${fail ? "a startup error" : "the ready app"}`, async ({page}) => {
    await mockNative(page, true);
    await page.emulateMedia({colorScheme: appearance, reducedMotion: fail ? "reduce" : "no-preference"});
    await page.clock.install();
    await page.addInitScript(({platform, index}) => {
      window.__LINARES_PLATFORM__ = platform;
      (window as any).testPlatform = platform;
      (window as any).deferBootstrap = true;
      Math.random = () => (index + .5) / 4;
    }, {platform, index});
    const images: string[] = [];
    page.on("request", r => {
      if (r.resourceType() === "image" && r.url().includes("/art/launch/")) images.push(r.url());
    });
    await page.goto("/");
    const splash = page.getByRole("status", {name: "Opening", exact: true});
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCSS("background-color", appearance === "dark" ? "rgb(37, 36, 34)" : "rgb(247, 246, 240)");
    await expect(splash.locator(".launch-logo")).toHaveCSS("fill", appearance === "dark" ? "rgb(255, 253, 246)" : "rgb(35, 35, 32)");
    await expect(splash.locator(".launch-blue")).toHaveCSS("fill", appearance === "dark" ? "rgb(107, 200, 220)" : "rgb(4, 124, 148)");
    const picture = splash.locator(".passage");
    const expected = new RegExp(`/launch/${art}\\.webp`);
    await expect(picture).toHaveCSS("background-image", expected);
    const animated = await splash.evaluate(el => el.getAnimations({subtree: true}).length > 0);
    expect(animated).toBe(!fail);
    const handoffs = () => page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "finish_launch").length);
    await expect.poll(handoffs).toBe(1);
    await page.evaluate(index => { Math.random = () => ((index + 1) % 4) / 4; }, index);
    const switched = appearance === "dark" ? "light" : "dark";
    await page.emulateMedia({colorScheme: switched});
    await expect(page.locator("html")).toHaveAttribute("data-appearance", switched);
    await expect(picture).toHaveCSS("background-image", expected);
    await expect.poll(() => images.length).toBe(1);
    await page.clock.fastForward(2000);
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCSS("opacity", "1");
    await expect(page.locator(".ios-app")).toHaveAttribute("inert", "");

    await page.evaluate(fail => {
      (window as any).failBootstrap = fail;
      (window as any).finishBootstrap();
    }, fail);
    await expect(splash).toHaveCount(0);
    await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");
    await expect(page.getByRole("button", {name: "New position", exact: true})).toBeEnabled();
    if (fail) await expect(page.getByRole("alert")).toContainText("Could not load positions");
    expect(await handoffs()).toBe(1);
  });
}

for (const fail of [false, true]) {
  test(fail ? "an immediate startup failure skips the reveal" : "a fast start loads settings during the reveal", async ({page}) => {
    await mockNative(page, true);
    await page.clock.install({time: new Date("2026-01-01T10:00:00Z")});
    await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
    await page.addInitScript(fail => {
      window.__LINARES_PLATFORM__ = "android";
      (window as any).testPlatform = "android";
      (window as any).failBootstrap = fail;
    }, fail);
    await page.goto("/");
    const splash = page.locator(".launch-splash");
    if (fail) {
      await expect(page.getByRole("alert")).toContainText("Could not load positions");
    } else {
      await expect.poll(() => page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "list_models"))).toBe(true);
      await expect(splash).toBeVisible();
      await page.clock.fastForward(450);
    }
    await expect(splash).toHaveCount(0);
    await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");
  });
}
