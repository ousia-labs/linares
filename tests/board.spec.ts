import { test, expect, expectBoardCoordinates, start, openSetupBoard, position, playMoves, setHints } from "./fixtures";
import { mockNative } from "./mock-native";

test("the setup perspective follows a position through chat, exploration and a new variation", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Flip board"}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  await expect(page.locator(".board-files span")).toHaveText([..."hgfedcba"]);
  await expect(page.locator(".board-ranks span")).toHaveText([..."12345678"]);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  const board = page.getByTestId("chessboard");
  await expect(board).toHaveAttribute("data-fen", start);
  await expect(board.locator("[data-square]").first()).toHaveAttribute("data-square", "h1");
  await expect(page.locator(".evaluation-bar")).toHaveAttribute("data-orientation", "black");
  await expect(page.locator(".evaluation-label")).toHaveAttribute("data-side", "top");
  await setHints(page, true);
  await expect(page.locator(".move-hint path")).toHaveAttribute("d", "M 15 8.4 L 15 25 L 22 25");
  await page.screenshot({path: ".local/screenshots/black-side-analysis.png"});
  await page.getByRole("button", {name: "Close board"}).click();
  await page.evaluate(() => {(window as any).responseText = "[1. e4 e5](#variation=e2e4,e7e5)";});
  await page.getByLabel("Message", {exact: true}).fill("My plan?");
  await page.getByRole("button", {name: "Send message"}).click();
  await page.getByRole("button", {name: "Explore variation: 1. e4 e5"}).click();
  await page.getByRole("button", {name: "Next move"}).click();
  await expect(board.locator("[data-square]").first()).toHaveAttribute("data-square", "h1");
  await page.getByRole("button", {name: "Edit position", exact: true}).click();
  await expect(page.locator(".chosen-tag span")).toHaveText(["Black"]);
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await expect(board.locator("[data-square]").first()).toHaveAttribute("data-square", "h1");
  await expect(board).toHaveAttribute("data-fen", /4P3.* b /);
  await page.getByRole("button", {name: "Close board"}).click();
  await expect(page.locator(".position-marker .board-files span")).toHaveText([..."hgfedcba"]);
  const creates = await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "create_thread"));
  expect(creates.map((c: any) => c.args)).toEqual([{fen: start, playerSide: "black", tags: ["Black"]}]);
});

test("the hint bulb stays transparent and undimmed while pressing and saving", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => {(window as any).testPlatform = "android";});
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await page.evaluate(() => {(window as any).deferSettings = true;});
  const toggle = page.locator(".move-hint-toggle");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({colorScheme});
    await expect(page.locator("html")).toHaveAttribute("data-appearance", colorScheme);
    for (const enabled of [true, false]) {
      await toggle.hover();
      await page.mouse.down();
      await expect(toggle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(toggle).toHaveCSS("box-shadow", "none");
      await page.mouse.up();
      await expect(toggle).toBeDisabled();
      await expect(toggle).toHaveCSS("opacity", "1");
      await expect(toggle.locator(".bulb-rays")).toHaveCSS("opacity", enabled ? "1" : "0");
      await page.evaluate(() => (window as any).finishSettings());
      await expect(toggle).toBeEnabled();
    }
  }
});

test("best move hints save immediately and match the study on both board colours", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("img", {name: "Evaluation: +0.35", exact: true})).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position"))).toHaveLength(1);
  await setHints(page, true);
  const arrow = page.getByRole("img", {name: "Best move: Nf3", exact: true});
  await expect(arrow).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position"))).toHaveLength(1);
  await expect(arrow).toHaveCSS("opacity", "0.82");
  await expect(arrow).toHaveCSS("pointer-events", "none");
  await expect(arrow.locator("path")).toHaveCSS("stroke", "rgb(244, 220, 123)");
  await expect(arrow.locator("path")).toHaveCSS("stroke-width", "2.4px");
  await expect(arrow.locator("polygon")).toHaveCSS("stroke", "none");
  await expect(arrow.locator("path")).toHaveAttribute("d", "M 65 71.6 L 65 55 L 58 55");
  for (const [colour, mode, width] of [["Green", "Light", 390], ["Blue", "Light", 390], ["Green", "Dark", 320], ["Blue", "Dark", 1440]] as const) {
    await page.setViewportSize({width, height: 844});
    await page.getByRole("button", {name: "Close board"}).click();
    await page.getByRole("button", {name: "Back to positions"}).click();
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    const dialog = page.getByRole("dialog", {name: "Settings", exact: true});
    await expect(dialog.getByRole("switch", {name: "Show best move", exact: true})).toHaveCount(0);
    await dialog.getByRole("radio", {name: colour, exact: true}).check();
    await dialog.getByRole("radio", {name: mode, exact: true}).check();
    expect(await dialog.locator("input[name='board-colour']:checked + span").evaluate(el => getComputedStyle(el).boxShadow)).not.toContain("inset");
    await page.screenshot({path: `.local/screenshots/hint-settings-${colour}-${mode}-${width}.png`});
    await dialog.getByRole("button", {name: "Close", exact: true}).click();
    await position(page, "t1").click();
    await page.getByRole("button", {name: "Explore starting position"}).click();
    await expect(arrow).toBeVisible();
    const board = (await page.getByTestId("chessboard").boundingBox())!;
    const overlay = (await arrow.boundingBox())!;
    for (const key of ["x", "y", "width", "height"] as const) expect(Math.abs(board[key] - overlay[key])).toBeLessThan(1);
    const toggle = (await page.getByRole("button", {name: "Hide best move", exact: true}).boundingBox())!;
    expect(Math.abs(toggle.x + toggle.width - board.x - board.width)).toBeLessThan(1);
    await expect(page.getByRole("button", {name: "Undo move", exact: true})).toHaveCount(0);
    await expect(page.locator(".variation-controls")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({path: `.local/screenshots/hint-${colour}-${mode}-${width}.png`});
  }
  await page.getByRole("button", {name: "Square g1", exact: true}).click();
  await page.getByRole("button", {name: "Square f3", exact: true}).click();
  await expect(page.getByRole("img", {name: "Best move: e5", exact: true})).toBeVisible();
  await page.screenshot({path: ".local/screenshots/hint-straight.png"});
  await page.getByRole("button", {name: "Hide best move", exact: true}).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", {name: "Show best move", exact: true})).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await setHints(page, true);
  await expect(page.locator(".move-hint")).toBeVisible();
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  const searches = await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position").length);
  await expect(page.locator(".position-marker")).toBeVisible();
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await expect(page.locator(".move-hint-toggle")).toHaveCount(0);
  await page.waitForTimeout(350);
  await expect(page.locator(".move-hint, .move-hint-error")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position").length)).toBe(searches);
  await page.screenshot({path: ".local/screenshots/chat-without-hint.png"});
  await page.reload();
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Hide best move", exact: true})).toHaveAttribute("aria-pressed", "true");
  const calls = await page.evaluate(() => (window as any).ipcCalls);
  expect(calls.some((call: any) => call.cmd === "send_message")).toBe(false);
});

test("normal exploration records one editable line beneath the board", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => { (window as any).testPlatform = "ios"; });
  await page.goto("/");
  await page.evaluate(() => {(window as any).hintMove = "b1c3";});
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  const strip = page.getByRole("navigation", {name: "Variation moves"});
  await expect(strip).toHaveCount(0);
  for (const move of ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6"]) {
    await page.getByRole("button", {name: `Square ${move.slice(0, 2)}`, exact: true}).click();
    await page.getByRole("button", {name: `Square ${move.slice(2)}`, exact: true}).click();
  }
  await expect(strip.locator(".variation-moves button")).toHaveText(["Start", "1. e4", "1... e5", "2. Nf3", "2... Nc6", "3. Bc4", "3... Nf6"]);
  await expect(strip.getByRole("button", {name: "Next move", exact: true})).toBeVisible();
  await expect(strip.getByRole("button", {name: "Next move", exact: true})).toBeDisabled();
  await strip.getByRole("button", {name: "2. Nf3", exact: true}).click();
  await expect(strip.locator("output")).toHaveText("3 / 6");
  await page.getByRole("button", {name: "Square d7", exact: true}).click();
  await page.getByRole("button", {name: "Square d6", exact: true}).click();
  await expect(strip.locator(".variation-moves button")).toHaveText(["Start", "1. e4", "1... e5", "2. Nf3", "2... d6"]);
  await expect(strip.getByRole("button", {name: "2... d6", exact: true})).toHaveAttribute("aria-current", "step");
  await expect(strip.getByRole("button", {name: "Next move", exact: true})).toBeDisabled();
  const branchedFen = await page.getByTestId("chessboard").getAttribute("data-fen");
  await strip.getByRole("button", {name: "Previous move", exact: true}).click();
  await strip.getByRole("button", {name: "Next move", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", branchedFen!);
  await expect(page.getByRole("img", {name: "Evaluation: +0.35", exact: true})).toBeVisible();
  for (const [width, appearance] of [[320, "dark"], [390, "light"], [1440, "dark"]] as const) {
    await page.setViewportSize({width, height: 844});
    await page.emulateMedia({colorScheme: appearance});
    await expect(page.locator("html")).toHaveAttribute("data-appearance", appearance);
    const board = (await page.getByTestId("chessboard").boundingBox())!;
    const nav = (await strip.boundingBox())!;
    expect(nav.y).toBeGreaterThanOrEqual(board.y + board.height);
    await expect(page.getByRole("button", {name: "Tags", exact: true})).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({path: `.local/screenshots/exploration-line-${width}-${appearance}.png`});
  }
  await strip.getByRole("button", {name: "Start", exact: true}).click();
  await expect(strip.getByRole("button", {name: "Previous move", exact: true})).toBeDisabled();
  await expect(strip.getByRole("button", {name: "Next move", exact: true})).toBeEnabled();
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await expect(page.locator(".variation-controls, .evaluation-bar")).toHaveCount(0);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await expect(strip).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => ["create_thread", "update_thread", "send_message"].includes(c.cmd)))).toBe(false);
});

test("move labels preserve black's move number and replace continuations from Start", async ({page}) => {
  await mockNative(page, false, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 42");
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  for (const move of ["g8f6", "g1f3"]) {
    await page.getByRole("button", {name: `Square ${move.slice(0, 2)}`, exact: true}).click();
    await page.getByRole("button", {name: `Square ${move.slice(2)}`, exact: true}).click();
  }
  await expect(page.locator(".variation-moves button")).toHaveText(["Start", "42... Nf6", "43. Nf3"]);
  await page.getByRole("button", {name: "Start", exact: true}).click();
  await page.getByRole("button", {name: "Square d7", exact: true}).click();
  await page.getByRole("button", {name: "Square d5", exact: true}).click();
  await expect(page.locator(".variation-moves button")).toHaveText(["Start", "42... d5"]);
});

test("saved variations retain the whole line, survive reopening, and remain independent snapshots", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Save variation", exact: true})).toHaveCount(0);
  await expect(page.getByRole("button", {name: /^Variations/})).toHaveCount(0);
  await playMoves(page, ["e2e4", "e7e5", "g1f3"]);
  await page.getByRole("button", {name: "1. e4", exact: true}).click();
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await expect(page.getByRole("button", {name: "Variation saved", exact: true})).toBeDisabled();
  const saves = await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "save_variation"));
  expect(saves).toHaveLength(1);
  expect(saves[0].args).toEqual({threadId: "t1", fen: start, moves: ["e2e4", "e7e5", "g1f3"]});
  await playMoves(page, ["c7c5"]);
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await expect(page.getByRole("button", {name: "Variations 2", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.reload();
  const entries = page.locator(".saved-variation-preview");
  const views = [[320, "Dark", "Green"], [390, "Light", "Blue"], [1440, "Light", "Green"]] as const;
  for (const [index, [width, appearance, colour]] of views.entries()) {
    if (index > 0) {
      await page.getByRole("button", {name: "Close board"}).click();
      await page.getByRole("button", {name: "Back to positions"}).click();
    }
    await page.setViewportSize({width, height: 844});
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    await page.getByRole("radio", {name: appearance, exact: true}).check();
    await page.getByRole("radio", {name: colour, exact: true}).check();
    await page.getByRole("button", {name: "Close", exact: true}).click();
    await position(page, "t1").click();
    await page.getByRole("button", {name: "Explore starting position"}).click();
    await page.getByRole("button", {name: "Variations 2", exact: true}).click();
    await expect(entries).toHaveText(["1. e4 c5", "1. e4 e5 2. Nf3"]);
    const saved = (await page.locator(".saved-variations").boundingBox())!;
    const board = (await page.getByTestId("chessboard").boundingBox())!;
    expect(saved.y).toBeGreaterThanOrEqual(board.y + board.height);
    await expect(page.getByRole("button", {name: "Tags", exact: true})).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({path: `.local/screenshots/saved-variations-${width}-${appearance}.png`});
  }
  await page.getByRole("button", {name: "1. e4 e5 2. Nf3", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await expect(page.locator(".variation-moves button")).toHaveText(["Start", "1. e4", "1... e5", "2. Nf3"]);
  await expect(page.locator(".variation-navigation output")).toHaveText("0 / 3");
  await expect(page.getByRole("button", {name: "Variation saved", exact: true})).toBeDisabled();
  await page.getByRole("button", {name: "2. Nf3", exact: true}).click();
  await playMoves(page, ["b8c6"]);
  await expect(page.getByRole("button", {name: "Save variation", exact: true})).toBeEnabled();
  await page.getByRole("button", {name: "Variations 2", exact: true}).click();
  await expect(entries).toHaveText(["1. e4 c5", "1. e4 e5 2. Nf3"]);
  const calls = await page.evaluate(() => (window as any).ipcCalls);
  expect(calls.some((c: any) => ["create_thread", "update_thread", "send_message", "save_variation"].includes(c.cmd))).toBe(false);
});

test("variation load and save failures preserve the current exploration and can be retried", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await page.evaluate(() => {(window as any).failListVariations = true;});
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("alert")).toContainText("Could not load variations");
  await playMoves(page, ["e2e4"]);
  const fen = await page.getByTestId("chessboard").getAttribute("data-fen");
  await expect(page.getByRole("button", {name: "Save variation", exact: true})).toBeDisabled();
  await page.evaluate(() => {(window as any).failListVariations = false; (window as any).failSaveVariation = true;});
  await page.getByRole("button", {name: "Try again", exact: true}).click();
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await expect(page.getByRole("alert")).toHaveText("Could not save variation");
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", fen!);
  await expect(page.getByRole("button", {name: /^Variations/})).toHaveCount(0);
  await page.evaluate(() => {(window as any).failSaveVariation = false;});
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await expect(page.getByRole("button", {name: "Variation saved", exact: true})).toBeDisabled();
  await expect(page.getByRole("button", {name: "Variations 1", exact: true})).toBeVisible();
});

test("deleting a saved variation requires confirmation and leaves other analyses unchanged", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await playMoves(page, ["e2e4"]);
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await page.getByRole("button", {name: "Variations 1", exact: true}).click();
  await page.getByRole("button", {name: "Delete variation", exact: true}).click();
  await page.getByRole("button", {name: "Cancel", exact: true}).click();
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "delete_variation"))).toBe(false);
  await page.getByRole("button", {name: "Delete variation", exact: true}).click();
  await page.evaluate(() => {(window as any).failDeleteVariation = true;});
  await page.getByRole("button", {name: "Delete", exact: true}).click();
  await expect(page.getByRole("alert")).toHaveText("Could not delete variation");
  await expect(page.locator(".saved-variation-preview")).toHaveText("1. e4");
  await page.evaluate(() => {(window as any).failDeleteVariation = false;});
  await page.getByRole("button", {name: "Delete", exact: true}).click();
  await expect(page.getByRole("button", {name: /^Variations/})).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Save variation", exact: true})).toBeEnabled();
  await expect(page.locator(".variation-moves button")).toHaveText(["Start", "1. e4"]);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.getByRole("button", {name: "Back to positions", exact: true}).click();
  await expect(page.locator(".position-row")).toHaveCount(4);
  await position(page, "t2").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: /^Variations/})).toHaveCount(0);
});

test("a suggested chat line can be saved without creating a conversation or changing messages", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.evaluate(() => {(window as any).responseText = "Try [1. e4 e5](#variation=e2e4,e7e5).";});
  await page.getByRole("textbox", {name: "Message", exact: true}).fill("A line please");
  await page.getByRole("button", {name: "Send message", exact: true}).click();
  await page.getByRole("button", {name: "Explore variation: 1. e4 e5", exact: true}).click();
  await page.getByRole("button", {name: "Save variation", exact: true}).click();
  await expect(page.getByRole("button", {name: "Variation saved", exact: true})).toBeDisabled();
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await expect(page.locator(".message")).toHaveCount(2);
  await expect(page.locator(".saved-variations")).toHaveCount(0);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await page.getByRole("button", {name: "Variations 1", exact: true}).click();
  await expect(page.locator(".saved-variation-preview")).toHaveText("1. e4 e5");
  const calls = await page.evaluate(() => (window as any).ipcCalls);
  expect(calls.filter((c: any) => c.cmd === "send_message")).toHaveLength(1);
  expect(calls.some((c: any) => c.cmd === "create_thread")).toBe(false);
});

test("evaluation retains the previous bar while updating, keeps White's perspective, and shares the hint request", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await expect(page.locator(".evaluation-bar")).toHaveCount(0);
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("img", {name: "Evaluation: +0.35", exact: true})).toBeVisible();
  const bar = page.locator(".evaluation-bar");
  const previousHeight = await bar.locator(".evaluation-white").getAttribute("style");
  await expect(bar.locator(".evaluation-label")).toHaveCSS("writing-mode", "horizontal-tb");
  await expect(bar.locator(".evaluation-label")).toHaveCSS("transform", "none");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height: 844});
    const b = (await bar.boundingBox())!;
    const board = (await page.getByTestId("chessboard").boundingBox())!;
    await expectBoardCoordinates(page, board);
    await expect(page.getByTestId("chessboard").getByText(/^[1-8a-h]$/)).toHaveCount(0);
    expect(b.x).toBeGreaterThan(board.x + board.width);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    expect(Math.abs(b.height - board.height)).toBeLessThan(1);
    expect(Math.abs(b.y - board.y)).toBeLessThan(1);
  }
  await page.evaluate(() => {
    (window as any).deferHints = true;
    (window as any).analysisLines = [{rank: 1, depth: 14, scoreType: "cp", score: -125, bound: null, pv: [], san: []}];
  });
  await page.getByRole("button", {name: "Square e2", exact: true}).click();
  await page.getByRole("button", {name: "Square e4", exact: true}).click();
  await expect(bar).toHaveAttribute("data-state", "loading");
  await expect(bar).toHaveAttribute("aria-busy", "true");
  await expect(bar).toHaveAccessibleName("Previous evaluation: +0.35. Updating.");
  await expect(bar.locator(".evaluation-white")).toHaveAttribute("style", previousHeight!);
  await expect(bar.locator(".evaluation-label")).toHaveText("+0.4");
  await expect.poll(() => page.evaluate(() => (window as any).pendingHints.length)).toBe(1);
  await setHints(page, true);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "analyze_position").length)).toBe(2);
  await page.evaluate(() => (window as any).pendingHints[0].resolve());
  await expect(page.getByRole("img", {name: "Evaluation: -1.25", exact: true})).toBeVisible();
  await expect(bar.locator(".evaluation-white")).toHaveCSS("transition-duration", "0.35s");
  await expect(page.getByRole("img", {name: "Best move: e5", exact: true})).toBeVisible();
  expect(await bar.locator(".evaluation-white").evaluate(el => parseFloat((el as HTMLElement).style.height))).toBeLessThan(50);
  await setHints(page, false);
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await expect(bar).toHaveAttribute("data-state", "ready");
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "analyze_position").length)).toBe(2);
  await page.emulateMedia({reducedMotion: "reduce"});
  await expect(bar.locator(".evaluation-white")).toHaveCSS("transition-duration", "0s");
});

test("missing scores and mismatched positions never display a fabricated evaluation", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  for (const invalid of [{analysisLines: []}, {analysisFen: start.replace(" w ", " b ")}]) {
    await page.evaluate(invalid => {delete (window as any).analysisLines; delete (window as any).analysisFen; Object.assign(window, invalid);}, invalid);
    await page.getByRole("button", {name: "Explore starting position"}).click();
    await expect(page.getByRole("img", {name: "Evaluation unavailable", exact: true})).toBeVisible();
    await expect(page.locator(".evaluation-white")).toHaveCount(0);
    await page.getByRole("button", {name: "Close board", exact: true}).click();
  }
});

test("position changes cancel pending hints and ignore late engine replies", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await page.evaluate(() => {(window as any).deferHints = true;});
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await setHints(page, true);
  await expect.poll(() => page.evaluate(() => (window as any).pendingHints.length)).toBe(1);
  const oldId = await page.evaluate(() => (window as any).pendingHints[0].requestId);
  await page.getByRole("button", {name: "Square e2", exact: true}).click();
  await page.getByRole("button", {name: "Square e4", exact: true}).click();
  await expect.poll(() => page.evaluate(id => (window as any).ipcCalls.some((call: any) => call.cmd === "cancel_analysis" && call.args.requestId === id), oldId)).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).pendingHints.length)).toBe(2);
  await page.evaluate(() => (window as any).pendingHints[0].resolve());
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await page.evaluate(() => (window as any).pendingHints[1].resolve());
  await expect(page.getByRole("img", {name: "Best move: e5", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Square e7", exact: true}).click();
  await page.getByRole("button", {name: "Square e5", exact: true}).click();
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any).pendingHints.length)).toBe(3);
  await setHints(page, false);
  const lastId = await page.evaluate(() => (window as any).pendingHints[2].requestId);
  expect(await page.evaluate(id => (window as any).ipcCalls.some((call: any) => call.cmd === "cancel_analysis" && call.args.requestId === id), lastId)).toBe(false);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  expect(await page.evaluate(id => (window as any).ipcCalls.some((call: any) => call.cmd === "cancel_analysis" && call.args.requestId === id), lastId)).toBe(true);
  await page.evaluate(() => (window as any).pendingHints[2].resolve());
  await expect(page.locator(".move-hint, .move-hint-error")).toHaveCount(0);
  await expect(page.locator(".evaluation-bar")).toHaveCount(0);
});

test("hints stay off in chat, setup, during agent searches and in chat variations", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await setHints(page, true);
  await expect(page.locator(".move-hint")).toBeVisible();
  const initialSearches = await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position").length);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.getByRole("button", {name: "Back to positions", exact: true}).click();
  await openSetupBoard(page);
  await expect(page.locator(".move-hint-toggle")).toHaveCount(0);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position"))).toHaveLength(initialSearches);
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await position(page, "t1").click();
  await page.waitForTimeout(350);
  await expect(page.locator(".move-hint")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position"))).toHaveLength(initialSearches);
  await page.evaluate(() => {
    (window as any).deferReply = true;
    (window as any).responseText = "Consider [1. e4 e5 2. Nf3](#variation=e2e4,e7e5,g1f3).";
  });
  await page.getByLabel("Message", {exact: true}).fill("Show a line");
  await page.getByRole("button", {name: "Send message", exact: true}).click();
  await expect(page.getByRole("button", {name: "Stop response", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Hide best move", exact: true})).toBeDisabled();
  await page.waitForTimeout(350);
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.getByRole("button", {name: "Explore variation: 1. e4 e5 2. Nf3", exact: true}).click();
  await expect(page.locator(".move-hint-toggle")).toHaveCount(0);
  const searches = await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position").length);
  await page.evaluate(() => (window as any).__TAURI_INTERNALS__.invoke("stop_turn", {threadId: "t1"}));
  await page.getByRole("button", {name: "Next move", exact: true}).click();
  await page.getByRole("button", {name: "2. Nf3", exact: true}).click();
  await page.evaluate(() => {(window as any).hintMove = "b1c3";});
  await page.getByRole("button", {name: "Square b8", exact: true}).click();
  await page.getByRole("button", {name: "Square c6", exact: true}).click();
  await expect(page.getByRole("img", {name: "Evaluation: +0.35", exact: true})).toBeVisible();
  await expect(page.locator(".move-hint")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position").length)).toBeGreaterThan(searches);
});

test("hint failures and invalid moves show no arrow, and failed saves restore the toggle", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await page.evaluate(() => {(window as any).failHints = true;});
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await setHints(page, true);
  await expect(page.getByText("Move hint unavailable", {exact: true})).toBeVisible();
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.evaluate(() => {(window as any).failHints = false; (window as any).hintMove = "e2e5";});
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByText("Move hint unavailable", {exact: true})).toBeVisible();
  await expect(page.locator(".move-hint")).toHaveCount(0);
  await page.evaluate(() => {(window as any).failSettings = true;});
  await page.getByRole("button", {name: "Hide best move", exact: true}).click();
  await expect(page.getByRole("alert")).toContainText("Could not save settings");
  await expect(page.getByRole("button", {name: "Hide best move", exact: true})).toHaveAttribute("aria-pressed", "true");
});

test("finished positions do not start a hint search", async ({page}) => {
  await mockNative(page, false, "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await setHints(page, true);
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "analyze_position"))).toHaveLength(0);
  await expect(page.locator(".move-hint, .move-hint-error")).toHaveCount(0);
  await expect(page.getByRole("img", {name: "Evaluation: 1-0", exact: true})).toBeVisible();
});

test("builds without an available engine keep move hints disabled", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => {(window as any).analysisUnavailable = true;});
  await page.goto("/");
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Show best move", exact: true})).toBeDisabled();
  await expect(page.getByRole("img", {name: "Evaluation unavailable", exact: true})).toBeVisible();
});

test("home-only creation and board setup work without tabs", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".mobile-header").getByRole("button")).toHaveCount(1);
  await expect(page.locator(".tab-bar")).toHaveCount(0);
  await expect(page.locator(".mobile-header").getByRole("button", {name: "New position"})).toHaveCount(0);
  await expect(page.getByRole("button", {name: "New position", exact: true})).toHaveCount(1);
  await openSetupBoard(page);
  await expect(page.getByTestId("chessboard").locator(".square-hit .drawn-piece")).toHaveCount(32);
  await expect(page.getByRole("button", {name: "White to move", exact: true})).toHaveCount(0);
  await page.getByRole("button", {name: "Square e2", exact: true}).click();
  await page.getByRole("button", {name: "Square e4", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /4P3/);
  await page.getByRole("button", {name: "Undo move", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();

  await page.getByRole("button", {name: "Square a2", exact: true}).click();
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /1PPPPPPP/);
  await page.getByRole("button", {name: "Starting position", exact: true}).click();
  await page.getByRole("button", {name: "Flip board", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await expect(page.locator(".board-ranks, .board-files, .evaluation-bar")).toHaveCount(0);
  await expect(page.getByTestId("chessboard").getByText(/^[1-8a-h]$/)).toHaveCount(0);
  await expect(page.getByLabel("Position FEN")).toHaveCount(0);
  await page.screenshot({path: ".local/screenshots/lucena-board.png"});
  expect(errors).toEqual([]);
});

for (const {name, moves, fen} of [
  {name: "black to move", moves: ["e2e4"], fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"},
  {name: "en passant", moves: ["e2e4", "a7a6", "e4e5", "d7d5"], fen: "rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3"},
  {name: "lost castling rights after returning the king", moves: ["e2e4", "e7e5", "e1e2", "g8f6", "e2e1", "f6g8"], fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w kq - 4 4"},
]) {
  test(`played positions keep ${name} without setup questions`, async ({page}) => {
    await mockNative(page, true);
    await page.goto("/");
    await openSetupBoard(page);
    for (const move of moves) {
      await page.getByRole("button", {name: `Square ${move.slice(0, 2)}`, exact: true}).click();
      await page.getByRole("button", {name: `Square ${move.slice(2)}`, exact: true}).click();
    }
    await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", fen);
    await page.getByRole("button", {name: "Undo move", exact: true}).click();
    await page.getByRole("button", {name: "Redo move", exact: true}).click();
    await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", fen);
    await page.getByRole("button", {name: "Continue", exact: true}).click();
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    await expect(page.getByRole("button", {name: "Explore starting position"})).toBeVisible();
    await expect(page.getByRole("dialog", {name: "Review position"})).toHaveCount(0);
    const calls = await page.evaluate(() => (window as any).ipcCalls);
    expect(calls.filter((call: any) => call.cmd === "create_thread").map((call: any) => call.args.fen)).toEqual([fen]);
    expect(calls.some((call: any) => call.cmd === "send_message")).toBe(false);
  });
}

test("switching modes without editing does not require setup review", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  await expect(page.getByRole("button", {name: "Explore starting position"})).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.find((call: any) => call.cmd === "create_thread").args.fen)).toBe(start);
});

test("manual edits remain unknown through play, undo, redo and reset", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();

  await page.getByRole("button", {name: "Square a2", exact: true}).click();
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await page.getByRole("button", {name: "Square e2", exact: true}).click();
  await page.getByRole("button", {name: "Square e4", exact: true}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  const review = page.getByRole("dialog", {name: "Review position"});
  await expect(review.locator(".rook-choice")).toHaveCount(4);
  await expect(review.getByRole("button", {name: /to move/})).toHaveCount(0);
  await review.getByRole("button", {name: "Close", exact: true}).click();
  await page.getByRole("button", {name: "Undo move", exact: true}).click();
  await expect(page.getByRole("button", {name: "Continue", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Undo move", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await page.getByRole("button", {name: "Redo move", exact: true}).click();
  await expect(page.getByRole("button", {name: "Continue", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Starting position", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await page.getByRole("button", {name: "Undo move", exact: true}).click();
  await expect(page.getByRole("button", {name: "Continue", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Redo move", exact: true}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  await expect(page.getByRole("button", {name: "Explore starting position"})).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "create_thread").map((call: any) => call.args.fen))).toEqual([start]);
});

test("resetting an edited draft restores known starting-position details", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await page.getByRole("button", {name: "Clear board", exact: true}).click();
  await expect(page.getByRole("button", {name: "Continue", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Starting position", exact: true}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  await expect(page.getByRole("button", {name: "Explore starting position"})).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.find((call: any) => call.cmd === "create_thread").args.fen)).toBe(start);
});

test.describe("touch setup review", () => {
  test.use({hasTouch: true});
  for (const appearance of ["light", "dark"] as const) {
    test(`${appearance} placement has two piece rows and defers relevant questions until Continue`, async ({page}) => {
      await mockNative(page, true);
      await page.emulateMedia({colorScheme: appearance});
      await page.goto("/");
      await openSetupBoard(page);
      await page.getByRole("button", {name: "Place pieces", exact: true}).tap();
      await expect(page.getByRole("button", {name: "White to move", exact: true})).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      const palette = page.locator(".palette");
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({width, height: 844});
        await palette.scrollIntoViewIfNeeded();
        await expect(palette.getByRole("button")).toHaveCount(12);
        const pieces = await palette.getByRole("button").all();
        const boxes = await Promise.all(pieces.slice(0, 12).map(piece => piece.boundingBox()));
        expect(new Set(boxes.slice(0, 6).map(box => box!.y)).size).toBe(1);
        expect(new Set(boxes.slice(6).map(box => box!.y)).size).toBe(1);
        expect(boxes[6]!.y).toBeGreaterThan(boxes[0]!.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await page.screenshot({path: `.local/screenshots/setup-palette-${appearance}-${width}.png`});
      }
      await page.setViewportSize({width: 390, height: 844});
      await page.getByRole("button", {name: "Flip board"}).tap();
      await page.getByRole("button", {name: "Clear board", exact: true}).tap();
      await page.getByRole("button", {name: "Continue", exact: true}).tap();
      await expect(page.getByRole("alert")).toHaveText("Check the pieces and kings before continuing.");
      await expect(page.getByRole("button", {name: "Save position"})).toHaveCount(0);
      for (const [piece, square] of [["White king", "e1"], ["Black king", "e8"], ["White pawn", "e5"], ["Black pawn", "d5"]]) {
        await page.getByRole("button", {name: piece, exact: true}).tap();
        await page.getByRole("button", {name: `Square ${square}`, exact: true}).tap();
      }
      await page.getByRole("button", {name: "Continue", exact: true}).tap();
      const review = page.getByRole("dialog", {name: "Review position"});
      await expect(review.locator(".rook-choice")).toHaveCount(0);
      await review.getByRole("button", {name: "d7-d5"}).tap();
      await expect(review.getByRole("button", {name: /Last move/})).toContainText("d7-d5");
      await page.screenshot({path: `.local/screenshots/setup-review-${appearance}.png`});
      await review.getByRole("button", {name: "Close", exact: true}).tap();
      await page.getByRole("button", {name: "White to move", exact: true}).tap();
      await expect(page.getByRole("button", {name: "Black to move", exact: true})).toBeVisible();
      await page.getByRole("button", {name: "Continue", exact: true}).tap();
      await expect(review).toHaveCount(0);
      await page.getByRole("button", {name: "Save position", exact: true}).tap();
      const calls = await page.evaluate(() => (window as any).ipcCalls);
      expect(calls.filter((call: any) => call.cmd === "create_thread").map((call: any) => call.args.fen)).toEqual(["4k3/8/8/3pP3/8/8/8/4K3 b - - 0 1"]);
      await expect(page.locator(".board-files span")).toHaveText([..."hgfedcba"]);
      expect(calls.some((call: any) => call.cmd === "send_message")).toBe(false);
    });
  }
});

test("castling questions name each side and save only the selected rights", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();

  await page.getByRole("button", {name: "Square a2", exact: true}).click();
  await page.getByRole("button", {name: "White pawn", exact: true}).click();
  await page.getByRole("button", {name: "Square a2", exact: true}).click();
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  const review = page.getByRole("dialog", {name: "Review position"});
  const pairs = review.locator(".rook-choice");
  await expect(pairs).toHaveCount(4);
  for (const colour of ["White", "Black"]) for (const wing of ["kingside", "queenside"]) {
    const rook = review.getByRole("button", {name: colour + " can still castle " + wing});
    await expect(rook).toHaveAttribute("aria-pressed", "true");
    await rook.click();
  }
  await expect(review.getByRole("button", {name: "Select all"})).toBeVisible();
  await review.getByRole("button", {name: "White can still castle kingside"}).click();
  await review.getByRole("button", {name: "Black can still castle queenside"}).click();
  await expect(review.locator(".rook-choice[aria-pressed=true]")).toHaveCount(2);
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate(mode => document.documentElement.dataset.appearance = mode, mode);
    for (const width of [320, 390]) {
      await page.setViewportSize({width, height: 844});
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await review.getByRole("button", {name: "Keep selected (2)"}).scrollIntoViewIfNeeded();
      await page.screenshot({path: `.local/screenshots/castling-question-${mode}-${width}.png`});
    }
  }
  await review.getByRole("button", {name: "Keep selected (2)"}).click();
  await page.getByRole("button", {name: "Confirm position", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  const fen = await page.evaluate(() => (window as any).ipcCalls.find((call: any) => call.cmd === "create_thread").args.fen);
  expect(fen).toBe(start.replace("KQkq", "Kq"));
});

test("promotion requires a choice and supports a knight", async ({page}) => {
  await page.goto("/");
  await openSetupBoard(page);
  await page.getByRole("button", {name: "Place pieces", exact: true}).click();
  await page.getByRole("button", {name: "Clear board", exact: true}).click();
  for (const [piece, square] of [["White king", "a1"], ["Black king", "h8"], ["White pawn", "a7"]]) {
    await page.getByRole("button", {name: piece, exact: true}).click();
    await page.getByRole("button", {name: `Square ${square}`, exact: true}).click();
  }
  await page.getByRole("button", {name: "Play moves", exact: true}).click();
  await page.getByRole("button", {name: "Square a7", exact: true}).click();
  await page.getByRole("button", {name: "Square a8", exact: true}).click();
  await page.getByRole("button", {name: "Promote to knight", exact: true}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /N6k/);
});
