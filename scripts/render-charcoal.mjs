// Run from the repository root with Node and Chrome. Render once so native
// boards and scrolling lists never need to generate or retain canvas textures.
import {chromium} from "@playwright/test";
import {readFile, writeFile} from "node:fs/promises";
const drawing = await readFile("scripts/charcoal/pieces.js", "utf8");
const board = await readFile("scripts/charcoal/board.js", "utf8");
const browser = await chromium.launch({channel: "chrome"});
try {
  const page = await browser.newPage();
  const moduleUrl = "data:text/javascript;base64," + Buffer.from(drawing).toString("base64");
  const source = board.replace("./pieces.js", moduleUrl) + "\nexport {place};";
  const images = await page.evaluate(async url => {
    const {paintBoard, place} = await import(url);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const result = {};
    for (const color of ["blue", "green"]) {
      canvas.width = canvas.height = 1152;
      paintBoard(canvas,{squares:Array(64).fill(null),medium:"coal",color});
      result[color] = canvas.toDataURL("image/webp",.9);
    }
    for (const color of ["b", "w"]) for (const type of "kqrbnp") {
      canvas.width = canvas.height = 224;
      ctx.scale(2.24,2.24);
      place(ctx,{type,color},"coal",4);
      result[color+type.toUpperCase()] = canvas.toDataURL("image/webp",.97);
    }
    return result;
  }, "data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
  for (const [name,data] of Object.entries(images)) {
    await writeFile("src/art/"+name+".webp", Buffer.from(data.split(",")[1], "base64"));
  }
} finally {
  await browser.close();
}
