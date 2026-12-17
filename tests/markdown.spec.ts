import { test, expect, position, start } from "./fixtures";
import { mockNative } from "./mock-native";

test("comparison tables keep playable moves when a chat is reopened", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await position(page, "t1").click();
  await page.evaluate(() => {
    (window as any).responseText = [
      "**Two ways to start**",
      "",
      "| Move | Idea |",
      "| --- | --- |",
      "| [1. e4](#variation=e2e4) | Opens the **f1 bishop’s** diagonal. |",
      "| [1. d4](#variation=d2d4) | Opens the c1 bishop’s diagonal. |",
      "| [1. e5](#variation=e2e5) | ~~Legal~~ Illegal from here. |",
      "",
      "![image](https://example.com/image.jpg)",
    ].join("\n");
  });
  await page.getByLabel("Message", {exact: true}).fill("Compare e4 and d4");
  await page.getByRole("button", {name: "Send message"}).click();
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["Move", "Idea"]);
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.locator("strong")).toHaveText("f1 bishop’s");
  await expect(table.locator("del")).toHaveText("Legal");
  await expect(table.getByRole("button")).toHaveCount(2);
  await expect(page.locator(".message-body img")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Send message"})).toBeVisible();
  await page.getByRole("button", {name: "Back to positions"}).click();
  await position(page, "t1").click();
  await table.getByRole("button", {name: "Explore variation: 1. d4"}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", start);
  await page.getByRole("button", {name: "Next move"}).click();
  await expect(page.getByTestId("chessboard")).toHaveAttribute("data-fen", /3P4/);
});

test("wide tables scroll independently of the chat on a narrow phone", async ({page}) => {
  await mockNative(page);
  await page.setViewportSize({width: 320, height: 844});
  await page.emulateMedia({colorScheme: "dark"});
  await page.goto("/");
  await position(page, "t1").click();
  await page.evaluate(() => {
    (window as any).deferReply = true;
    (window as any).responseText = [
      "| Move | Piece | From | To | Example reply |",
      "| --- | --- | --- | --- | --- |",
      "| [1. e4](#variation=e2e4) | Pawn | e2 | e4 | [1... e5](#variation=e2e4,e7e5) |",
      "| [1. d4](#variation=d2d4) | Pawn | d2 | d4 | [1... d5](#variation=d2d4,d7d5) |",
    ].join("\n");
  });
  await page.getByLabel("Message", {exact: true}).fill("Compare first moves");
  await page.getByRole("button", {name: "Send message"}).click();
  await expect(page.getByRole("button", {name: "Stop response"})).toBeVisible();
  const wrapper = page.locator(".message-table");
  await expect(wrapper.getByRole("table")).toBeVisible();
  for (const size of ["17px", "34px"]) {
    await page.evaluate(font => {document.documentElement.style.fontSize = font;}, size);
    await expect(page.locator(".timeline")).toHaveJSProperty("scrollLeft", 0);
    expect(await page.locator(".timeline").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await wrapper.evaluate(el => {
      el.scrollLeft = el.scrollWidth;
      return el.scrollLeft;
    })).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await page.getByRole("button", {name: "Stop response"}).click();
});
