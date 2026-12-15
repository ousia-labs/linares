import { test, expect, start, photoFixture, openPhoto } from "./fixtures";
import { mockNative } from "./mock-native";

for (const source of ["camera", "library"]) {
  test(`${source} review keeps Black below without changing White's turn`, async ({page}) => {
    await mockNative(page, true);
    await page.addInitScript(() => {(window as any).testPlatform = "android";});
    await page.goto("/");
    if (source === "camera") {
      await page.evaluate(fen => {
        (window as any).recognitionSquares = [...fen.split(" ")[0].replaceAll("/", "").replaceAll("8", "........")].reverse();
      }, start);
      await page.getByTestId("camera-photo-input").setInputFiles(photoFixture);
    } else {
      await openPhoto(page);
      const rotate = page.getByRole("button", {name: "Rotate position 90 degrees"});
      await rotate.click();
      await rotate.click();
    }
    const photo = page.getByTestId("photo-board");
    await expect(photo.locator("[data-square]").first()).toHaveAttribute("data-square", "h1");
    await expect(photo.locator('[data-square="e8"] [data-piece="bK"]')).toHaveCount(1);
    await page.getByRole("button", {name: "Square a2", exact: true}).click();
    await page.getByRole("button", {name: "Remove piece", exact: true}).click();
    await page.getByRole("button", {name: "Undo correction"}).click();
    await page.getByRole("button", {name: "White to move"}).click();
    await page.getByRole("button", {name: "No castling", exact: true}).click();
    await page.getByRole("button", {name: "Confirm position", exact: true}).click();
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    await expect(page.locator(".board-ranks span")).toHaveText([..."12345678"]);
    const created = await page.evaluate(() => (window as any).ipcCalls.find((item: any) => item.cmd === "create_thread"));
    expect(created.args).toEqual({fen: start.replace("KQkq", "-"), playerSide: "black", tags: ["Black"]});
  });
}

for (const [platform, appearance, width] of [["android", "light", 390], ["ios", "dark", 320]] as const) {
  test(`${platform} camera capture goes straight to the shared photo review`, async ({page}) => {
    await mockNative(page, true);
    await page.addInitScript(({platform, appearance}) => {
      (window as any).testPlatform = platform;
      localStorage.setItem("linares.appearance", appearance);
    }, {platform, appearance});
    await page.emulateMedia({colorScheme: appearance});
    await page.setViewportSize({width, height: 844});
    await page.goto("/");
    for (let attempt = 1; attempt <= 2; attempt++) {
      await page.getByRole("button", {name: "New position", exact: true}).click();
      const sheet = page.getByRole("dialog", {name: "New position", exact: true});
      await expect(sheet.getByRole("button")).toHaveCount(4);
      await expect(sheet.getByRole("button", {name: "Photo library", exact: true})).toBeVisible();
      if (attempt === 1) await page.screenshot({path: `.local/screenshots/camera-sheet-${platform}-${appearance}.png`});
      const pending = page.waitForEvent("filechooser");
      await sheet.getByRole("button", {name: "Take photo", exact: true}).click();
      const picker = await pending;
      expect(await picker.element().getAttribute("capture")).toBe("environment");
      expect(await picker.element().getAttribute("accept")).toBe("image/*");
      expect(picker.isMultiple()).toBe(false);
      await picker.setFiles(photoFixture);
      await expect(sheet).toHaveCount(0);
      await expect(page.getByTestId("photo-board")).toBeVisible();
      await expect(page.getByRole("button", {name: "Confirm position"})).toHaveCount(0);
      await expect(page.getByRole("group", {name: "Side to move"})).toBeVisible();
      const calls = await page.evaluate(() => (window as any).ipcCalls);
      expect(calls.filter((c: any) => c.cmd === "recognize_position")).toHaveLength(attempt);
      expect(calls.some((c: any) => c.cmd === "send_message" || c.cmd === "create_thread")).toBe(false);
      await expect(page.getByTestId("camera-photo-input")).toHaveValue("");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole("button", {name: "Close board", exact: true}).click();
    }
  });
}

test("cancelled camera capture leaves the sheet open and the library picker remains separate", async ({page}) => {
  await mockNative(page, true);
  await page.addInitScript(() => {(window as any).testPlatform = "android";});
  await page.goto("/");
  await page.getByRole("button", {name: "New position", exact: true}).click();
  const pending = page.waitForEvent("filechooser");
  await page.getByRole("button", {name: "Take photo", exact: true}).click();
  await (await pending).setFiles([]);
  await expect(page.getByRole("dialog", {name: "New position", exact: true})).toBeVisible();
  await expect(page.getByTestId("photo-board")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "recognize_position"))).toBe(false);
  const library = page.waitForEvent("filechooser");
  await page.getByRole("button", {name: "Photo library", exact: true}).click();
  const picker = await library;
  expect(await picker.element().getAttribute("capture")).toBeNull();
  await picker.setFiles(photoFixture);
  await expect(page.getByTestId("photo-board")).toBeVisible();
});

test("iOS Photo library bypasses the file menu and recovers from cancellation and import errors", async ({page}) => {
  await mockNative(page, true);
  await page.addInitScript(() => {(window as any).testPlatform = "ios";});
  let fileMenus = 0;
  page.on("filechooser", () => {fileMenus++;});
  await page.goto("/");
  await page.getByRole("button", {name: "New position"}).click();
  const sheet = page.getByRole("dialog", {name: "New position"});
  const library = sheet.getByRole("button", {name: "Photo library"});
  await expect(page.getByTestId("library-photo-input")).toHaveCount(0);
  await library.click();
  await expect(library).toBeEnabled();
  await expect(sheet.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "pick_library_photo"))).toHaveLength(1);

  await page.evaluate(() => {(window as any).libraryError = "Choose an image smaller than 20 MB.";});
  await library.click();
  await expect(sheet.getByRole("alert")).toHaveText("Choose an image smaller than 20 MB.");
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "recognize_position"))).toBe(false);

  const bytes = photoFixture.buffer.toString("base64");
  await page.evaluate(image => {
    (window as any).libraryError = null;
    (window as any).libraryPhoto = "data:image/png;base64," + image;
  }, bytes);
  await library.click();
  await expect(page.getByTestId("photo-board")).toBeVisible();
  expect(fileMenus).toBe(0);
  expect(await page.evaluate(() => (window as any).ipcCalls.filter((c: any) => c.cmd === "recognize_position").map((c: any) => c.args.image))).toEqual([bytes]);
});

test("closing the iOS source sheet ignores a late photo download", async ({page}) => {
  await mockNative(page, true);
  await page.addInitScript(() => {
    const w = window as any;
    w.testPlatform = "ios";
    w.libraryPhoto = new Promise(resolve => {w.finishPhoto = resolve;});
  });
  await page.goto("/");
  await page.getByRole("button", {name: "New position"}).click();
  await page.getByRole("button", {name: "Photo library"}).click();
  await expect(page.getByRole("button", {name: "Take photo"})).toBeDisabled();
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await page.getByRole("button", {name: "New position"}).click();
  await page.evaluate(() => (window as any).finishPhoto("data:image/jpeg;base64,AA=="));
  await expect(page.getByRole("button", {name: "Photo library"})).toBeEnabled();
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "recognize_position"))).toBe(false);
});

test("oversized camera photos show an error in the creation sheet without starting recognition", async ({page}) => {
  await mockNative(page, true);
  await page.addInitScript(() => {(window as any).testPlatform = "android";});
  await page.goto("/");
  await page.getByRole("button", {name: "New position", exact: true}).click();
  await page.getByTestId("camera-photo-input").setInputFiles({name: "large.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(20 * 1024 * 1024 + 1)});
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Choose an image smaller than 20 MB.");
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "recognize_position"))).toBe(false);
});

test("desktop creation keeps the library without offering a phone camera", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await page.getByRole("button", {name: "New position", exact: true}).click();
  await expect(page.getByRole("button", {name: "Take photo", exact: true})).toHaveCount(0);
  await expect(page.getByTestId("camera-photo-input")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Photo library", exact: true})).toBeVisible();
});

for (const appearance of ["light", "dark"]) {
  test(`photo review in ${appearance} mode requires confirmation and saves the corrected position`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await mockNative(page, true);
    await page.addInitScript(appearance => localStorage.setItem("linares.appearance", appearance), appearance);
    await page.goto("/");
    await openPhoto(page);
    await expect(page.getByTestId("photo-board")).toBeVisible();
    const confirm = page.getByRole("button", {name: "Confirm position", exact: true});
    await expect(confirm).toHaveCount(0);
    await page.getByRole("button", {name: "White to move", exact: true}).click();
    await expect(page.locator(".rook-choice[aria-pressed=true]")).toHaveCount(4);
    await page.getByRole("button", {name: "Keep all", exact: true}).click();
    await expect(confirm).toBeEnabled();
    await page.getByRole("button", {name: "Edit board", exact: true}).click();
    await page.getByRole("button", {name: "Square a2", exact: true}).click();
    await page.getByRole("button", {name: "Remove piece", exact: true}).click();
    await expect(confirm).toHaveCount(0);
    await page.getByRole("button", {name: "Undo correction", exact: true}).click();
    await page.getByRole("button", {name: "Rotate position 90 degrees", exact: true}).click();
    await page.getByRole("button", {name: "Undo correction", exact: true}).click();
    await page.getByRole("button", {name: "White to move", exact: true}).click();
    await page.getByRole("button", {name: "No castling", exact: true}).click();
    await expect(confirm).toBeEnabled();
    await expect(page.locator(".move-hint")).toHaveCount(0);
    await expect(page.locator(".recognition-status")).toHaveCount(0);
    await expect(page.locator(".photo-last-move")).toHaveCount(0);
    expect(await page.locator(".photo-review").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({path: `.local/screenshots/photo-review-${appearance}.png`});
    await confirm.click();
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    await expect(page.getByTestId("photo-board")).toHaveCount(0);
    const created = await page.evaluate(() => (window as any).ipcCalls.filter((item: any) => item.cmd === "create_thread"));
    expect(created).toHaveLength(1);
    expect(created[0].args.fen).toBe(start.replace("KQkq", "-"));
    expect(await page.evaluate(() => (window as any).ipcCalls.some((item: any) => item.cmd === "send_message"))).toBe(false);
  });
}

for (const appearance of ["light", "dark"]) {
  test(`photo uncertainty in ${appearance} mode must be resolved before saving and returns on undo`, async ({page}) => {
    await mockNative(page, true);
    await page.addInitScript(appearance => localStorage.setItem("linares.appearance", appearance), appearance);
    await page.setViewportSize({width: 390, height: 844});
    await page.goto("/");
    await page.evaluate(() => {
      const squares = Array(64).fill(".");
      squares[4] = "k";
      squares[60] = "K";
      squares[35] = "?";
      squares[37] = "?";
      (window as any).recognitionSquares = squares;
    });
    await openPhoto(page);
    const confirm = page.getByRole("button", {name: "Confirm position", exact: true});
    await expect(confirm).toHaveCount(0);
    await expect(page.locator(".unknown-piece")).toHaveCount(2);
    await expect(page.getByRole("status").filter({hasText: "Tap each ?"})).toHaveText("Tap each ? to choose a piece or mark the square empty.");
    await expect(page.getByLabel("Position and orientation are correct", {exact: true})).toHaveCount(0);
    await page.getByRole("button", {name: "Rotate position 90 degrees", exact: true}).click();
    await expect(page.getByRole("button", {name: "Uncertain square d5", exact: true})).toBeVisible();
    await page.getByRole("button", {name: "Undo correction", exact: true}).click();
    const uncertain = page.getByRole("button", {name: "Uncertain square d4", exact: true});
    await uncertain.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", {name: "White knight", exact: true}).click();
    await expect(confirm).toHaveCount(0);
    await expect(page.locator(".unknown-piece")).toHaveCount(1);
    await page.getByRole("button", {name: "Uncertain square f4", exact: true}).click();
    await page.getByRole("button", {name: "Mark square empty", exact: true}).click();
    await expect(page.locator(".unknown-piece")).toHaveCount(0);
    await page.getByRole("button", {name: "White to move", exact: true}).click();
    await expect(confirm).toBeEnabled();
    await page.getByRole("button", {name: "Edit board", exact: true}).click();
    await page.getByRole("button", {name: "Undo correction", exact: true}).click();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Uncertain square f4", exact: true})).toBeVisible();
    await page.getByRole("button", {name: "Uncertain square f4", exact: true}).click();
    await page.getByRole("button", {name: "Mark square empty", exact: true}).click();
    await page.getByRole("button", {name: "White to move", exact: true}).click();
    await confirm.click();
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    const calls = await page.evaluate(() => (window as any).ipcCalls);
    const created = calls.filter((call: any) => call.cmd === "create_thread");
    expect(created).toHaveLength(1);
    expect(created[0].args.fen).toBe("4k3/8/8/8/3N4/8/8/4K3 w - - 0 1");
    expect(calls.filter((call: any) => call.cmd === "recognize_position")).toHaveLength(1);
    expect(calls.some((call: any) => call.cmd === "send_message")).toBe(false);
  });
}

test("failed photo recognition can be retried without displaying a fabricated board", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await page.evaluate(() => {(window as any).failRecognition = true;});
  await openPhoto(page);
  await expect(page.getByRole("alert")).toHaveText("Photo recognition failed. Try another photo.");
  await expect(page.getByTestId("photo-board")).toHaveCount(0);
  await expect(page.getByTestId("chessboard")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Save position"})).toHaveCount(0);
  await page.evaluate(() => {(window as any).failRecognition = false;});
  await page.getByRole("button", {name: "Try again", exact: true}).click();
  await expect(page.getByTestId("photo-board")).toBeVisible();
});

test("leaving a pending recognition ignores its late result", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await page.evaluate(() => {(window as any).deferRecognition = true;});
  await openPhoto(page);
  const status = page.getByRole("status", {name: "Recognizing position"});
  await expect(status).toHaveText("");
  await expect(status.locator(".thinking-mark")).toBeVisible();
  await expect(page.locator(".source-photo img")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).pendingRecognition.length)).toBe(1);
  await page.getByRole("button", {name: "Close board", exact: true}).click();
  await page.evaluate(() => {(window as any).pendingRecognition[0]();});
  await expect(page.getByTestId("photo-board")).toHaveCount(0);
  await expect(page.getByText("No positions yet", {exact: true})).toBeVisible();
  expect(await page.evaluate(() => (window as any).ipcCalls.some((item: any) => item.cmd === "create_thread"))).toBe(false);
});

test("photo review preserves duplicate kings for correction and asks about en passant", async ({page}) => {
  await mockNative(page, true);
  await page.goto("/");
  await page.evaluate(() => {
    const squares = Array(64).fill(".");
    for (const [index, piece] of [[4, "k"], [60, "K"], [59, "K"], [27, "p"], [28, "P"]]) squares[index as number] = piece;
    (window as any).recognitionSquares = squares;
  });
  await openPhoto(page);
  await expect(page.getByTestId("photo-board").locator('[data-piece="wK"]')).toHaveCount(2);
  await page.getByRole("button", {name: "Square d1", exact: true}).click();
  await page.getByRole("button", {name: "Remove piece", exact: true}).click();
  await page.getByRole("button", {name: "White to move", exact: true}).click();
  await expect(page.getByRole("button", {name: "Confirm position"})).toHaveCount(0);
  await page.getByRole("button", {name: "d7-d5", exact: true}).click();
  await page.getByRole("button", {name: "Confirm position", exact: true}).click();
  await page.getByRole("button", {name: "Save position", exact: true}).click();
  const fen = await page.evaluate(() => (window as any).ipcCalls.find((item: any) => item.cmd === "create_thread").args.fen);
  expect(fen).toBe("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
});

for (const [name, mimeType] of [["board.HEIC", ""], ["board.heif", "application/octet-stream"]]) {
  test(`iOS imports ${name} without an image MIME type and uses the normalized preview`, async ({page}) => {
    await mockNative(page, true);
    await page.addInitScript(() => {
      (window as any).testPlatform = "ios";
      const canvas = document.createElement("canvas");
      canvas.width = 80; canvas.height = 64;
      canvas.getContext("2d")!.fillRect(0, 0, 80, 64);
      (window as any).recognitionPreview = canvas.toDataURL("image/jpeg");
    });
    await page.goto("/");
    await page.getByRole("button", {name: "New position", exact: true}).click();
    await page.getByTestId("camera-photo-input").setInputFiles({name, mimeType, buffer: Buffer.from("mock HEIC bytes")});
    await expect(page.getByTestId("photo-board")).toBeVisible();
    await page.getByRole("button", {name: "Show photo", exact: true}).click();
    const preview = page.getByRole("img", {name: "Imported chess position"});
    await expect(preview).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
    await expect.poll(() => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([80, 64]);
    await page.getByRole("button", {name: "Show board", exact: true}).click();
    await page.getByRole("button", {name: "White to move", exact: true}).click();
    await page.getByRole("button", {name: "No castling", exact: true}).click();
    await page.getByRole("button", {name: "Confirm position", exact: true}).click();
    await page.getByRole("button", {name: "Save position", exact: true}).click();
    await expect(page.getByRole("button", {name: "Explore starting position", exact: true})).toBeVisible();
    const calls = await page.evaluate(() => (window as any).ipcCalls);
    expect(calls.filter((call: any) => call.cmd === "create_thread")).toHaveLength(1);
    expect(calls.some((call: any) => call.cmd === "send_message")).toBe(false);
  });
}
