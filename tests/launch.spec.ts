import { test, expect } from "./fixtures";
import { mockNative } from "./mock-native";

for (const appearance of ["light", "dark"] as const) {
  const fail = appearance === "dark";
  test(`Desktop ${appearance} launch shows the rook then ${fail ? "a startup error" : "the ready app"}`, async ({page}) => {
    await mockNative(page, true);
    await page.emulateMedia({colorScheme: appearance, reducedMotion: fail ? "reduce" : "no-preference"});
    await page.clock.install();
    await page.addInitScript(() => {
      window.__LINARES_PLATFORM__ = "macos";
      (window as any).testPlatform = "macos";
      (window as any).deferBootstrap = true;
    });
    await page.goto("/");
    const splash = page.getByRole("status", {name: "Opening", exact: true});
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCSS("background-color", appearance === "dark" ? "rgb(37, 36, 34)" : "rgb(247, 246, 240)");
    await expect(splash.locator(".launch-logo")).toHaveCSS("fill", appearance === "dark" ? "rgb(255, 253, 246)" : "rgb(35, 35, 32)");
    await expect(splash.locator(".launch-blue")).toHaveCSS("fill", appearance === "dark" ? "rgb(107, 200, 220)" : "rgb(4, 124, 148)");
    await expect(splash.locator(".motes, circle")).toHaveCount(0);
    const picture = splash.locator(".passage");
    const expected = /loading-rook\.png/;
    await expect(picture).toHaveCSS("background-image", expected);
    const animated = await splash.evaluate(el => el.getAnimations({subtree: true}).length > 0);
    expect(animated).toBe(!fail);
    const handoffs = () => page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "finish_launch").length);
    await expect.poll(handoffs).toBe(1);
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

for (const platform of ["android", "ios"]) for (const fail of [false, true]) {
  test(`${platform} keeps the native launch screen until ${fail ? "the error" : "Positions"} is ready`, async ({page}) => {
    await mockNative(page, true);
    await page.clock.install({time: new Date("2026-01-01T10:00:00Z")});
    await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
    const appearance = fail ? "light" : "dark";
    await page.emulateMedia({colorScheme: appearance});
    await page.addInitScript(platform => {
      window.__LINARES_PLATFORM__ = platform;
      (window as any).testPlatform = platform;
      (window as any).deferBootstrap = true;
    }, platform);
    await page.goto("/");
    const handoffs = () => page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "finish_launch").length);
    await expect(page.locator(".ios-app")).toHaveAttribute("inert", "");
    await expect(page.locator("html")).toHaveAttribute("data-appearance", appearance);
    const switched = appearance === "dark" ? "light" : "dark";
    await page.emulateMedia({colorScheme: switched});
    await expect(page.locator("html")).toHaveAttribute("data-appearance", switched);
    await expect(page.locator(".launch-splash")).toHaveCount(0);
    expect(await handoffs()).toBe(0);
    await page.evaluate(fail => {
      (window as any).failBootstrap = fail;
      (window as any).finishBootstrap();
    }, fail);
    // Without advancing the clock, the native launch screen can already give way to the app.
    await expect.poll(handoffs).toBe(1);
    await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");
    await expect(page.locator(".launch-splash")).toHaveCount(0);
    if (fail) await expect(page.getByRole("alert")).toContainText("Could not load positions");
    else await expect(page.getByRole("button", {name: "New position", exact: true})).toBeEnabled();
  });
}

for (const fail of [false, true]) {
  test(fail ? "an immediate startup failure skips the reveal" : "a fast start loads settings during the reveal", async ({page}) => {
    await mockNative(page, true);
    await page.clock.install({time: new Date("2026-01-01T10:00:00Z")});
    await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
    await page.addInitScript(fail => {
      window.__LINARES_PLATFORM__ = "macos";
      (window as any).testPlatform = "macos";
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
