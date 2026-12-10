import { test, expect } from "./fixtures";
import { mockNative } from "./mock-native";

for (const appearance of ["light", "dark"] as const) for (const fail of [false, true]) {
  test(`static ${appearance} launch reveals ${fail ? "a startup error" : "the ready app"}`, async ({page}) => {
    await mockNative(page, true);
    await page.emulateMedia({colorScheme: appearance, reducedMotion: fail ? "reduce" : "no-preference"});
    await page.clock.install();
    await page.addInitScript(() => {
      window.__LINARES_PLATFORM__ = "android";
      (window as any).testPlatform = "android";
      (window as any).deferBootstrap = true;
    });
    await page.goto("/");
    const splash = page.getByRole("status", {name: "Opening", exact: true});
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCSS("background-color", appearance === "dark" ? "rgb(44, 44, 44)" : "rgb(244, 244, 240)");
    await expect(splash.locator(".launch-logo")).toHaveCSS("fill", appearance === "dark" ? "rgb(238, 238, 238)" : "rgb(44, 44, 44)");
    await expect(splash.locator(".launch-blue")).toHaveCSS("fill", "rgb(0, 122, 145)");
    expect(await splash.evaluate(el => el.getAnimations({subtree: true}).length)).toBe(0);
    await page.clock.fastForward(2000);
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCSS("opacity", "1");
    await expect(page.locator(".ios-app")).toHaveAttribute("inert", "");
    expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "finish_launch"))).toBe(false);

    await page.evaluate(fail => {
      (window as any).failBootstrap = fail;
      (window as any).finishBootstrap();
    }, fail);
    await expect(splash).toHaveCount(0);
    await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");
    await expect(page.getByRole("button", {name: "New position", exact: true})).toBeEnabled();
    if (fail) await expect(page.getByRole("alert")).toContainText("Could not load positions");
    await expect.poll(() => page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "finish_launch").length)).toBe(1);
  });
}
