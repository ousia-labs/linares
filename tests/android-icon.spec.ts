import {test, expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("Android foreground leaves padding inside the launcher mask", async ({page}) => {
  const relative = "mipmap-xxxhdpi/ic_launcher_foreground.png";
  const icon = await readFile(`src-tauri/icons/android/${relative}`);
  expect(icon.equals(await readFile(`src-tauri/gen/android/app/src/main/res/${relative}`))).toBe(true);
  const xmlPath = "mipmap-anydpi-v26/ic_launcher.xml";
  const xml = await readFile(`src-tauri/icons/android/${xmlPath}`, "utf8");
  expect(xml).toBe(await readFile(`src-tauri/gen/android/app/src/main/res/${xmlPath}`, "utf8"));
  await page.setContent('<canvas width="288" height="288"></canvas>');
  const bounds = await page.evaluate(async ({data, xml}) => {
    const image = new Image();
    image.src = data;
    await image.decode();
    const source = document.createElement("canvas");
    source.width = source.height = 432;
    const context = source.getContext("2d")!;
    const inset = new DOMParser().parseFromString(xml, "application/xml").querySelector("foreground > inset")!;
    const padding = ["Left", "Top", "Right", "Bottom"].map(side => {
      const value = inset.getAttribute(`android:inset${side}`)!;
      if (!value.endsWith("%")) throw new Error("Expected percentage icon padding");
      return parseFloat(value) / 100 * 432;
    });
    context.drawImage(image, padding[0], padding[1], 432 - padding[0] - padding[2], 432 - padding[1] - padding[3]);
    const pixels = context.getImageData(0, 0, 432, 432).data;
    let radius = 0, count = 0;
    for (let y = 0; y < 432; y++) for (let x = 0; x < 432; x++) {
      const i = (y * 432 + x) * 4;
      if (pixels[i + 3] > 200 && pixels[i] < 100) {
        radius = Math.max(radius, Math.hypot(x - 216, y - 216));
        count++;
      }
    }
    const canvas = document.querySelector("canvas")!;
    const preview = canvas.getContext("2d")!;
    preview.arc(144, 144, 144, 0, Math.PI * 2);
    preview.clip();
    preview.fillStyle = "#f4f4f0";
    preview.fillRect(0, 0, 288, 288);
    preview.drawImage(source, -72, -72);
    return {radius, count};
  }, {data: `data:image/png;base64,${icon.toString("base64")}`, xml});
  expect(bounds.count).toBeGreaterThan(10000);
  expect(bounds.radius).toBeLessThan(132);
  await page.locator("canvas").screenshot({path: ".local/screenshots/android-icon-circle.png"});
});
