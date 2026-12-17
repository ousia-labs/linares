import { test, expect, start, openSetupBoard, position } from "./fixtures";
import { mockNative } from "./mock-native";
import { mkdir } from "node:fs/promises";

test.describe("mobile viewport", () => {
  test.use({isMobile: true, hasTouch: true});

  test("pinching the app keeps the page at its original scale", async ({page}) => {
    await mockNative(page, true);
    await page.goto("/");
    await expect(page.getByRole("heading", {name: "Positions"})).toBeVisible();
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.synthesizePinchGesture", {
      x: 195, y: 400, scaleFactor: 2, gestureSourceType: "touch",
    });
    expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1);
    await openSetupBoard(page);
    await expect(page.getByTestId("chessboard")).toBeInViewport({ratio: 1});
  });
});

test("palette case studies capture the real app with isolated sample data", async ({page}) => {
  const output = ".local/screenshots";
  await mkdir(output, {recursive: true});
  await page.clock.setFixedTime(new Date("2026-11-30T12:00:00Z"));
  await mockNative(page);
  await page.goto("/");
  await expect(page.locator(".position-row")).toHaveCount(4);
  await expect(page.locator(".ios-app")).toHaveCSS("background-color", "rgb(247, 246, 240)");
  await expect(page.locator(".home-footer .filled-button")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.locator(".board-thumbnail").first()).toHaveCSS("background-image", /green\.webp/);
  await page.screenshot({path: `${output}/library.png`});

  await position(page, "t3").click();
  await page.evaluate(() => {(window as any).responseText = "Castling brings the king to g1 and the rook to f1. A possible continuation is [4. O-O Nf6 5. d3 O-O](#variation=e1g1,g8f6,d2d3,e8g8).\n\nAfter d3, the c1-bishop has a route into play. Keep an eye on f2, which is attacked by the bishop on c5.";});
  await page.getByLabel("Message", {exact: true}).fill("How can I improve my king safety?");
  await page.getByRole("button", {name: "Send message", exact: true}).click();
  const line = page.getByRole("button", {name: "Explore variation: 4. O-O Nf6 5. d3 O-O", exact: true});
  await expect(line).toBeVisible();
  await expect(page.getByRole("button", {name: "Stop response", exact: true})).toHaveCount(0);
  await expect(line.locator("span")).toHaveCSS("background-image", "linear-gradient(rgb(53, 93, 61), rgb(53, 93, 61))");
  await page.screenshot({path: `${output}/discussion.png`});

  await line.click();
  await page.getByRole("button", {name: "5. d3", exact: true}).click();
  await expect(page.getByRole("button", {name: "5. d3", exact: true})).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.getByRole("button", {name: "Square d3", exact: true})).toHaveCSS("box-shadow", "none");
  await page.waitForFunction(() => document.querySelector(".board-frame")!.getAnimations({subtree: true}).every(animation => animation.playState !== "running"));
  await page.screenshot({path: `${output}/analysis.png`});

  const palette: Record<string, string> = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    return {...Object.fromEntries(["--canvas", "--ink", "--muted", "--focus"].map(name => [name, css.getPropertyValue(name).trim()])), white: "#ffffff"};
  });
  const luminance = (hex: string) => {
    const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  for (const [text, background] of [["--ink", "--canvas"], ["--muted", "--canvas"], ["white", "--focus"]]) {
    const a = luminance(palette[text]), b = luminance(palette[background]);
    expect((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toBeGreaterThanOrEqual(4.5);
  }
});

for (const [width, appearance] of [[320, "light"], [390, "dark"]] as const) {
  test(`text at 200% stays readable and controls remain reachable at ${width}px`, async ({page}) => {
    await mockNative(page);
    await page.addInitScript(appearance => localStorage.setItem("linares.appearance", appearance), appearance);
    await page.setViewportSize({width, height: 844});
    await page.goto("/");
    await page.addStyleTag({content: ":root {font-size: 34px !important;}"});
    const noOverflow = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const overflowing = await page.locator(".sheet-body, .settings-row, .settings-account, .board-content, .timeline").evaluateAll(elements => elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
      expect(overflowing).toEqual([]);
    };
    await noOverflow();
    await position(page, "t1").click();
    await page.getByRole("textbox", {name: "Message", exact: true}).fill("Explain the position");
    await page.getByRole("button", {name: "Send message", exact: true}).click();
    await expect(page.locator(".message.assistant .message-body")).toHaveCSS("font-size", "34px");
    await noOverflow();
    await page.screenshot({path: `.local/screenshots/large-text-chat-${width}.png`});
    await page.getByRole("button", {name: "Back to positions"}).click();
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    await noOverflow();
    await page.screenshot({path: `.local/screenshots/large-text-settings-${width}.png`});
    for (const row of ["Model: Test model", "Language: English"]) {
      await page.getByRole("button", {name: row, exact: true}).click();
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      await noOverflow();
      await page.getByRole("button", {name: "Back to settings"}).click();
    }
    await page.getByRole("button", {name: "Close", exact: true}).click();
    await openSetupBoard(page);
    await page.getByRole("button", {name: "Place pieces", exact: true}).click();
    await page.getByRole("button", {name: "Square a2", exact: true}).click();
    await noOverflow();
    await page.screenshot({path: `.local/screenshots/large-text-board-${width}.png`});
    await page.getByRole("button", {name: "Continue", exact: true}).click();
    await page.getByRole("button", {name: "No castling", exact: true}).click();
    await page.getByRole("button", {name: "Confirm position", exact: true}).click();
    await noOverflow();
    await page.screenshot({path: `.local/screenshots/large-text-review-${width}.png`});
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Explore starting position"})).toBeVisible();
  });
}

test("main controls have at least 44px touch targets without enlarging icons", async ({page}) => {
  await mockNative(page);
  await page.setViewportSize({width: 320, height: 844});
  await page.goto("/");
  const checkTargets = async (selector: string) => {
    for (const target of await page.locator(selector).all()) {
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  };
  await checkTargets(".mobile-header button, .tag-controls button, .home-footer button");
  const checkPositionHeader = async () => {
    const header = page.locator(".mobile-header");
    await expect(header.getByRole("button")).toHaveCount(2);
    await expect(header.getByRole("button", {name: "Settings"})).toHaveCount(0);
    await expect(header.locator("button:last-child .sketch-pencil")).toBeVisible();
    await expect(page.locator(".position-heading")).toBeEmpty();
    await checkTargets(".mobile-header button");
  };
  await position(page, "t1").click();
  await checkPositionHeader();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await checkPositionHeader();
  await page.getByRole("button", {name: "Close board"}).click();
  await page.getByRole("button", {name: "Back to positions"}).click();
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await checkTargets("dialog button, dialog .settings-choice-options label");
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await checkTargets(".setup-dialog .sheet-header button, .setup-panel .tools button, .palette button, .setup-footer button");
});

test("buttons suppress native blue tap flashes and retain visible keyboard focus", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  const checkTapHighlight = async () => {
    const colours = await page.locator("button, [role='button'], input, select").evaluateAll(elements => [...new Set(elements.map(el => getComputedStyle(el).getPropertyValue("-webkit-tap-highlight-color")))]);
    expect(colours).toEqual(["rgba(0, 0, 0, 0)"]);
  };
  await checkTapHighlight();
  const plus = page.getByRole("button", {name: "New position", exact: true});
  await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");
  await plus.focus();
  await expect(plus).toHaveCSS("outline-style", "solid");
  const box = (await plus.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(plus).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(await plus.evaluate(el => getComputedStyle(el).boxShadow)).toContain("128, 128, 128");
  await page.mouse.up();
  await checkTapHighlight();
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await checkTapHighlight();
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await checkTapHighlight();
});

for (const [width, appearance, scale] of [[390, "light", 1], [320, "dark", 1], [320, "light", 2], [1440, "dark", 1]] as const) {
  test(`variation highlights wrap without overlap at ${width}px ${appearance} ${scale}x`, async ({page}) => {
    await mockNative(page);
    await page.addInitScript(mode => localStorage.setItem("linares.appearance", mode), appearance);
    await page.setViewportSize({width, height: 844});
    await page.goto("/");
    if (scale === 2) await page.addStyleTag({content: ":root {font-size: 34px !important;}"});
    await position(page, "t1").click();
    await page.evaluate(() => {
      (window as any).responseText = "Consider these continuations:\n\n[First](#variation=e2e4,e7e5,g1f3)  \n[Second](#variation=d2d4,d7d5,c2c4)  \n[Longer](#variation=e2e4,e7e5,g1f3,b8c6,f1c4,g8f6,d2d3,f8c5,e1g1,d7d6,b1c3,e8g8)";
    });
    await page.getByLabel("Message", {exact: true}).fill("Show variations");
    await page.getByRole("button", {name: "Send message"}).click();
    const links = page.locator(".variation-link");
    await expect(links).toHaveCount(3);
    const boxes = await links.evaluateAll(elements => elements.map(el => {
      const box = el.getBoundingClientRect();
      return {top: box.top, bottom: box.bottom, height: box.height};
    }));
    expect(boxes[0].height).toBeLessThan(32 * scale);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom - .5);
    const paint = await links.first().locator("span").evaluate(el => {
      const style = getComputedStyle(el);
      return {height: parseFloat(style.backgroundSize.split(" ")[1]), font: parseFloat(style.fontSize), boxHeight: el.getBoundingClientRect().height};
    });
    expect(paint.height / paint.font).toBeGreaterThan(1.2);
    expect(paint.height / paint.font).toBeLessThan(1.45);
    expect(paint.boxHeight).toBeGreaterThanOrEqual(paint.height);
    expect(await page.locator(".timeline").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({path: `.local/screenshots/compact-variations-${width}-${appearance}-${scale}.png`});
    for (let index = 0; index < 3; index++) {
      await links.nth(index).click();
      await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
      await expect(page.locator(".variation-moves button")).toHaveCount(index === 2 ? 13 : 4);
      await page.getByRole("button", {name: "Next move", exact: true}).click();
      await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", index === 1 ? /3P4/ : /4P3/);
      await page.getByRole("button", {name: "Close board", exact: true}).click();
    }
  });
}

test("phone and desktop layouts keep the footer visible without overflow", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height: 844});
    await expect(page.getByRole("button", {name: "New position", exact: true})).toBeVisible();
    const dimensions = await page.evaluate(() => ({width: innerWidth, scroll: document.documentElement.scrollWidth}));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
    const footer = (await page.locator(".home-footer").boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual(844);
    await expect(page.locator(".mobile-header img, .mobile-header h1")).toHaveCount(0);
    await page.screenshot({path: `.local/screenshots/lucena-home-${width}.png`});
  }
});

for (const appearance of ["light", "dark"] as const) {
  test(`${appearance} appearance keeps the simplified screens and image sheet usable`, async ({page}) => {
    await page.emulateMedia({colorScheme: appearance});
    await mockNative(page);
    await page.goto("/");
    const dark = appearance === "dark";
    await expect(page.locator(".ios-app")).toHaveCSS("background-color", dark ? "rgb(37, 36, 34)" : "rgb(247, 246, 240)");
    await expect(page.locator(".mobile-header")).toHaveCSS("border-bottom-width", "0px");
    await expect(page.locator(".position-open")).toHaveText(["", "", "", ""]);
    await expect(page.locator(".position-open").first()).toHaveAccessibleName("Open position 1");
    await expect(page.locator(".home-footer button")).toHaveText("");
    const tags = page.locator(".tag-filters");
    expect(await tags.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(tags).toHaveCSS("flex-wrap", "nowrap");
    await page.getByRole("button", {name: "New position", exact: true}).click();
    const sheet = page.getByRole("dialog", {name: "New position"});
    await expect(sheet.getByRole("button")).toHaveCount(3);
    await expect(sheet.getByRole("button", {name: "Photo library"})).toBeVisible();
    await page.screenshot({path: `.local/screenshots/${appearance}-new-position.png`});
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("button", {name: "New position", exact: true})).toBeFocused();
    await position(page, "t1").click();
    await expect(page.locator(".position-marker .board-thumbnail")).toHaveCSS("width", "254px");
    await expect(page.locator(".chat-view > .position-marker")).toBeInViewport();
    await expect(page.locator(".timeline .position-marker")).toHaveCount(0);
    await expect(page.locator(".position-context, .message-byline, .mobile-header h1")).toHaveCount(0);
    await page.getByLabel("Message", {exact: true}).fill("Explain the position");
    await page.getByRole("button", {name: "Send message"}).click();
    await expect(page.locator(".message.user .message-body")).toHaveCSS("background-color", dark ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)");
    await expect(page.locator(".send-button")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await page.screenshot({path: `.local/screenshots/${appearance}-chat.png`});
    await page.getByRole("button", {name: "Explore starting position"}).click();
    await expect(page.getByRole("button", {name: "Flip board"})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Starting position", exact: true})).toHaveCount(0);
    await expect(page.locator(".player-label, [aria-label='Board mode']")).toHaveCount(0);
    await page.getByRole("button", {name: "Edit position", exact: true}).click();
    await expect(page.getByRole("dialog", {name: "Edit position"})).toBeVisible();
    await page.getByRole("button", {name: "Close", exact: true}).click();
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({width, height: 844});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.screenshot({path: `.local/screenshots/${appearance}-explorer-${width}.png`});
    }
  });
}
