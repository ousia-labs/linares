import { test, expect, expectBoardCoordinates, start, openSetupBoard, position } from "./fixtures";
import { mockNative } from "./mock-native";

for (const [platform, appearance, width] of [["android", "light", 390], ["ios", "dark", 320]] as const) {
  test(`${platform} composer accepts keyboard text and waits for explicit Send`, async ({page}) => {
    await mockNative(page);
    await page.addInitScript(({platform, appearance}) => {
      (window as any).testPlatform = platform;
      localStorage.setItem("linares.appearance", appearance);
    }, {platform, appearance});
    await page.emulateMedia({colorScheme: appearance});
    await page.setViewportSize({width, height: 844});
    await page.goto("/");
    await position(page, "t1").click();
    const composer = page.locator(".composer");
    const draft = page.getByRole("textbox", {name: "Message", exact: true});
    const send = page.getByRole("button", {name: "Send message", exact: true});
    await expect(composer.getByRole("button")).toHaveCount(1);
    await expect(send).toBeDisabled();
    await expect(draft).toBeEditable();
    await expect(draft).toHaveAttribute("maxlength", "20000");
    await draft.fill("My question: ");
    await page.keyboard.insertText("Why not knight f3?");
    await draft.press("Enter");
    await page.keyboard.insertText("What changes after that?");
    await expect(draft).toHaveValue("My question: Why not knight f3?\nWhat changes after that?");
    await expect(send).toBeEnabled();
    let calls = await page.evaluate(() => (window as any).ipcCalls);
    expect(calls.filter((c: any) => c.cmd === "send_message")).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(send).toHaveCSS("width", "44px");
    await page.screenshot({path: `.local/screenshots/keyboard-composer-${platform}-${appearance}.png`});
    await draft.fill("Why not Nf3?");
    await page.evaluate(() => {(window as any).deferReply = true;});
    await send.click();
    await expect(draft).toBeDisabled();
    await expect(composer.getByRole("button")).toHaveCount(1);
    calls = await page.evaluate(() => (window as any).ipcCalls);
    expect(calls.filter((c: any) => c.cmd === "send_message").map((c: any) => c.args.text)).toEqual(["Why not Nf3?"]);
    expect(calls.some((c: any) => c.cmd.startsWith("plugin:dictation|"))).toBe(false);
    await page.getByRole("button", {name: "Stop response", exact: true}).click();
    await expect(draft).toBeEditable();
    await expect(draft).toHaveValue("");
    await expect(send).toBeDisabled();
  });
}

test("editing from a playable chat line keeps the position, moves, messages and draft", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.evaluate(() => {(window as any).responseText = "Consider [1. e4 e5 2. Nf3](#variation=e2e4,e7e5,g1f3). Invalid: [e5](#variation=e2e5).";});
  await page.getByLabel("Message", {exact: true}).fill("Show a line");
  await page.getByRole("button", {name: "Send message"}).click();
  const line = page.getByRole("button", {name: "Explore variation: 1. e4 e5 2. Nf3", exact: true});
  await expect(line).toBeVisible();
  await expect(page.locator(".variation-link")).toHaveCount(1);
  await page.screenshot({path: ".local/screenshots/lucena-variation-chat.png"});
  await page.getByLabel("Message", {exact: true}).fill("Keep this draft");
  await line.click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await expect(page.getByRole("button", {name: "Previous move", exact: true})).toBeDisabled();
  await page.getByRole("button", {name: "Next move", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /4P3/);
  await page.getByRole("button", {name: "Next move", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /4p3/);
  await page.getByRole("button", {name: "Previous move", exact: true}).click();
  await expect(page.getByRole("button", {name: "1. e4", exact: true})).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", {name: "2. Nf3", exact: true}).click();
  await expect(page.getByRole("button", {name: "Next move", exact: true})).toBeDisabled();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /5N2/);
  await expect(page.getByRole("button", {name: "Square f3", exact: true})).toHaveCSS("box-shadow", "none");
  await expect(page.getByRole("button", {name: "Square g1", exact: true})).toHaveCSS("box-shadow", "none");
  await page.getByRole("button", {name: "Square b8", exact: true}).click();
  await page.getByRole("button", {name: "Square c6", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /2n5/);
  await page.getByRole("button", {name: "Previous move", exact: true}).click();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height: 844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole("button", {name: "Start new analysis", exact: true})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Edit position", exact: true})).toBeVisible();
    await page.waitForFunction(() => document.querySelector(".board-frame")!.getAnimations({subtree: true}).every(animation => animation.playState !== "running"));
    await page.screenshot({path: `.local/screenshots/lucena-variation-board-${width}.png`});
  }
  await page.getByRole("button", {name: "Close board"}).click();
  await expect(page.getByLabel("Message", {exact: true})).toHaveValue("Keep this draft");
  await expect(page.locator(".position-marker")).toHaveCount(1);
  await line.click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await page.getByRole("button", {name: "2. Nf3", exact: true}).click();
  await page.getByRole("button", {name: "Edit position", exact: true}).click();
  await page.getByLabel("Position title").fill("My opening");
  const tag = page.getByRole("textbox", {name: "New tag"});
  await tag.fill("Repertoire");
  await tag.press("Enter");
  await expect(page.getByRole("button", {name: "Remove tag Repertoire"})).toBeVisible();
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await expect(page.getByRole("heading", {name: "My opening"})).toBeVisible();
  await expect(page.getByRole("button", {name: "2. Nf3", exact: true})).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /5N2/);
  await page.getByRole("button", {name: "Close board"}).click();
  await expect(page.getByRole("heading", {name: "My opening"})).toBeVisible();
  await expect(page.locator(".message")).toHaveCount(2);
  await expect(page.getByLabel("Message", {exact: true})).toHaveValue("Keep this draft");
  await page.getByRole("button", {name: "Back to positions"}).click();
  await expect(page.locator(".position-row")).toHaveCount(4);
  await expect(position(page, "t1")).toHaveText("My opening");
  await position(page, "t1").click();
  await expect(page.locator(".message")).toHaveCount(2);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  const calls = await page.evaluate(() => (window as any).ipcCalls);
  expect(calls.filter((call: any) => call.cmd === "send_message")).toHaveLength(1);
  expect(calls.filter((call: any) => call.cmd === "create_thread")).toHaveLength(0);
});

test("tool decisions leave no visual trace in chat", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByLabel("Message", {exact: true}).fill("Inspect this position");
  await page.getByRole("button", {name: "Send message", exact: true}).click();
  await expect(page.getByText("The central pawns are still on their starting squares.", {exact: true})).toBeVisible();
  await expect(page.locator(".token-usage, .evidence, .tool-detail, .engine-lines")).toHaveCount(0);
});

test("closing a variation restores the reading position in a long discussion", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.evaluate(() => {(window as any).responseText = "Position notes.\n\n".repeat(30) + "[1. e4 e5](#variation=e2e4,e7e5)\n\n" + "Further notes.\n\n".repeat(30);});
  await page.getByLabel("Message", {exact: true}).fill("Explain this");
  await page.getByRole("button", {name: "Send message"}).click();
  const line = page.getByRole("button", {name: "Explore variation: 1. e4 e5", exact: true});
  await line.scrollIntoViewIfNeeded();
  const scroll = await page.locator(".timeline").evaluate(element => element.scrollTop);
  expect(scroll).toBeGreaterThan(100);
  await line.click();
  await page.getByRole("button", {name: "Close board"}).click();
  await expect.poll(() => page.locator(".timeline").evaluate(element => element.scrollTop)).toBe(scroll);
  await expect(line).toBeVisible();
});

test("running answers stay attached when returning home and can still be stopped", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Edit position", exact: true}).click();
  await page.getByLabel("Position title", {exact: true}).fill("Club game");
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await page.evaluate(() => {(window as any).deferReply = true;});
  await page.getByLabel("Message", {exact: true}).fill("Assess this");
  await page.getByRole("button", {name: "Send message"}).click();
  await expect(page.getByRole("button", {name: "Stop response"})).toBeVisible();
  await expect(page.getByRole("button", {name: "Edit position", exact: true})).toBeDisabled();
  const title = page.getByRole("button", {name: "Club game", exact: true});
  await expect(title).toBeDisabled();
  await expect(title).toHaveCSS("opacity", "1");
  await expect(page.locator(".thinking-mark path")).toHaveCount(3);
  await expect(page.locator(".thinking")).toHaveText("");
  expect(await page.locator(".thinking-mark").evaluate(element => element.getAnimations({subtree: true}).length)).toBe(2);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Edit position", exact: true})).toBeDisabled();
  await page.getByRole("button", {name: "Close board"}).click();
  await page.getByRole("button", {name: "Back to positions"}).click();
  await expect(page.getByRole("button", {name: "New position", exact: true})).toBeDisabled();
  await expect(position(page, "t2")).toBeDisabled();
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Stop response"}).click();
  await expect(page.getByText("Stopped", {exact: true})).toBeVisible();
});

test("chat coordinates sit outside the centered board at phone and desktop sizes", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await expect(page.locator(".board-ranks, .board-files")).toHaveCount(0);
  await position(page, "t1").click();
  for (const [width, height, size] of [[320, 844, 254], [390, 844, 254], [390, 480, 180], [390, 400, 150], [1440, 960, 254]]) {
    await page.setViewportSize({width, height});
    const thumbnail = page.locator(".position-marker .board-thumbnail");
    await expect(thumbnail).toHaveCSS("width", size + "px");
    const board = (await thumbnail.boundingBox())!;
    expect(board.height).toBe(size);
    expect(board.x + board.width / 2).toBe(width / 2);
    await expectBoardCoordinates(page, board);
    await expect(page.getByLabel("Message", {exact: true})).toBeInViewport({ratio: 1});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({path: `.local/screenshots/chat-coordinates-${width}-${height}.png`});
  }
});

for (const appearance of ["light", "dark"] as const) {
  test(`${appearance} thinking mark matches the board and alternates movement with rotation`, async ({page}) => {
    await page.emulateMedia({colorScheme: appearance, reducedMotion: "no-preference"});
    await mockNative(page);
    await page.goto("/");
    await position(page, "t1").click();
    await page.evaluate(() => {(window as any).deferReply = true;});
    await page.getByLabel("Message", {exact: true}).fill("Assess this");
    await page.getByRole("button", {name: "Send message"}).click();
    const mark = page.locator(".thinking-mark");
    await expect(mark).toBeVisible();
    await expect(page.locator(".thinking")).toHaveText("");
    await expect(page.locator(".thinking")).toHaveAccessibleName("Thinking");
    await expect(mark.locator("path").first()).toHaveCSS("fill", appearance === "dark" ? "rgb(238, 238, 238)" : "rgb(44, 44, 44)");
    for (const colour of ["Green", "Blue"]) {
      await page.getByRole("button", {name: "Back to positions"}).click();
      await page.getByRole("button", {name: "Settings", exact: true}).click();
      await page.getByRole("radio", {name: colour, exact: true}).check();
      await page.getByRole("button", {name: "Close", exact: true}).click();
      await position(page, "t1").click();
      const boardColour = await page.locator(".position-marker").evaluate(element => {
        const swatch = element.appendChild(document.createElement("i"));
        swatch.style.color = "var(--board-dark)";
        const colour = getComputedStyle(swatch).color;
        swatch.remove();
        return colour;
      });
      await expect(page.locator(".position-marker .board-thumbnail")).toHaveCSS("background-image", new RegExp(colour.toLowerCase()));
      await expect(mark.locator(".corner-accent")).toHaveCSS("fill", boardColour);
      let firstFrame: Buffer | undefined;
      for (const [time, centers] of [
        [0, [[42, 40], [86, 84], [42, 84]]],
        [1600, [[42, 40], [86, 84], [86, 40]]],
        [3200, [[86, 40], [42, 84], [86, 84]]],
        [4800, [[86, 40], [42, 84], [42, 40]]],
        [6400, [[86, 84], [42, 40], [86, 40]]],
        [8000, [[86, 84], [42, 40], [42, 84]]],
        [9600, [[42, 84], [86, 40], [42, 40]]],
        [11200, [[42, 84], [86, 40], [86, 84]]],
        [12800, [[42, 40], [86, 84], [42, 84]]],
      ] as const) {
        await mark.evaluate((element, time) => {
          for (const animation of element.getAnimations({subtree: true})) {
            animation.pause();
            animation.currentTime = time;
          }
        }, time);
        expect(await mark.locator("path").evaluateAll(paths => paths.map(element => {
          const path = element as SVGPathElement;
          const {x, y, width, height} = path.getBBox();
          const matrix = path.ownerSVGElement!.getScreenCTM()!.inverse().multiply(path.getScreenCTM()!);
          const point = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(matrix);
          return [Math.round(point.x), Math.round(point.y)];
        }))).toEqual(centers);
        // Isolate the SVG for exact pixel comparisons. Chrome dithers the
        // paper, and subpixel layout can include a 1px strip outside the SVG.
        const frame = await mark.screenshot({
          style: ".thinking-mark { background: var(--canvas); outline: 2px solid var(--canvas); }",
          path: `.local/screenshots/thinking-${appearance}-${colour}-${time}.png`,
        });
        if (time === 0) firstFrame = frame;
        else if (time === 12800) expect(frame.equals(firstFrame!)).toBe(true);
        else expect(frame.equals(firstFrame!)).toBe(false);
      }
      await page.screenshot({path: `.local/screenshots/thinking-${appearance}-${colour}-chat.png`});
    }
    await page.emulateMedia({reducedMotion: "reduce"});
    await expect(mark.locator(".corner-tiles")).toHaveCSS("animation-name", "none");
    await expect(mark.locator(".corner-accent")).toHaveCSS("animation-name", "none");
    await expect(mark).toBeVisible();
    await page.getByRole("button", {name: "Stop response"}).click();
    await expect(mark).toHaveCount(0);
  });
}

test("iOS saves positions without starting a chat request", async ({page}) => {
  await page.setViewportSize({width: 402, height: 874});
  await mockNative(page, true);
  await page.addInitScript(() => {
    (window as any).iosBuild = true;
    Object.defineProperty(window, "innerHeight", {value: 778, configurable: true});
    Object.defineProperty(window, "outerHeight", {value: 874, configurable: true});
  });
  await page.goto("/");
  await expect(page.locator(".ios-app")).toHaveCSS("height", "874px");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  await expect(page.getByLabel("Message", {exact: true})).toBeEnabled();
  await expect(page.getByLabel("Message", {exact: true})).toHaveAttribute("placeholder", "Ask about this position");
  const calls = await page.evaluate(() => (window as any).ipcCalls);
  expect(calls.filter((call: any) => call.cmd === "create_thread")).toHaveLength(1);
  expect(calls.filter((call: any) => call.cmd === "send_message")).toHaveLength(0);
});
