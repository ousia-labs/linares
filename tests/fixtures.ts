import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const test = base.extend({
  page: async ({page}, use) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({colorScheme: "light"});
    await use(page);
  },
});

export const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const photoFixture = {name: "board.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6B9sAAAAASUVORK5CYII=", "base64")};

export async function openPhoto(page: Page) {
  await page.locator(".home-footer").getByRole("button", {name: "New position", exact: true}).click();
  await page.getByTestId("library-photo-input").setInputFiles(photoFixture);
}

export async function openSetupBoard(page: Page) {
  await page.locator(".home-footer").getByRole("button", { name: "New position", exact: true }).click();
  await page.getByRole("button", { name: /Set up position/ }).click();
  await expect(page.getByTestId("chessboard")).toBeVisible();
}

export function position(page: Page, id: string) {
  return page.locator(`.position-open:has([data-board-id="library-${id}"])`);
}

export async function expectBoardCoordinates(page: Page, board: {x: number; y: number; width: number; height: number}) {
  const ranks = page.locator(".board-ranks > span");
  const files = page.locator(".board-files > span");
  await expect(ranks).toHaveText([..."87654321"]);
  await expect(files).toHaveText([..."abcdefgh"]);
  for (let index = 0; index < 8; index++) {
    const rank = (await ranks.nth(index).boundingBox())!;
    const file = (await files.nth(index).boundingBox())!;
    expect(rank.x).toBeGreaterThanOrEqual(0);
    expect(rank.x + rank.width).toBeLessThanOrEqual(board.x);
    expect(file.y).toBeGreaterThanOrEqual(board.y + board.height);
    expect(Math.abs(rank.y + rank.height / 2 - (board.y + (index + .5) * board.height / 8))).toBeLessThan(.5);
    expect(Math.abs(file.x + file.width / 2 - (board.x + (index + .5) * board.width / 8))).toBeLessThan(.5);
  }
}

export async function playMoves(page: Page, moves: string[]) {
  for (const move of moves) {
    await page.getByRole("button", {name: `Square ${move.slice(0, 2)}`, exact: true}).click();
    await page.getByRole("button", {name: `Square ${move.slice(2, 4)}`, exact: true}).click();
  }
}

export async function dragSheet(page: Page, dx: number, dy: number, cancel = false) {
  const handle = page.locator("dialog[open] .sheet-drag-area");
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + 5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, {steps: 8});
  if (cancel) await handle.dispatchEvent("pointercancel", {pointerId: 1});
  await page.mouse.up();
}

export async function setHints(page: Page, checked: boolean) {
  const toggle = page.locator(".board-toolbar .move-hint-toggle");
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute("aria-pressed") !== String(checked)) await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(checked));
  await expect(toggle).toHaveAccessibleName(checked ? "Hide best move" : "Show best move");
  await expect(toggle).toHaveAttribute("title", checked ? "Hide best move" : "Show best move");
}
