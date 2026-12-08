import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const {arasan, recognition} = JSON.parse(read("third-party/runtime-assets.json"));

test("native verification pins match the assets prepared by the build scripts", () => {
  const android = read("src-tauri/gen/android/app/src/main/java/com/robinsrimal/linares/EngineFiles.kt");
  assert.equal(android.match(/const val NAME = "([^"]+)"/)?.[1], arasan.network.file);
  assert.equal(android.match(/const val HASH = "([^"]+)"/)?.[1], arasan.network.sha256);
  assert.equal(Number(android.match(/file.length\(\) != (\d+)L/)?.[1]), arasan.network.size);

  const ios = read("src-tauri/src/ios.rs");
  assert.equal(ios.match(/include_bytes!\("..\/..\/.local\/arasan-src\/network\/([^"]+)"/)?.[1], arasan.network.file);
  assert.equal(ios.match(/cache.join\("([^"]+)"/)?.[1], arasan.network.file);
  assert.equal(ios.match(/const HASH: &str = "([^"]+)"/)?.[1], arasan.network.sha256);

  const inference = read("src-tauri/src/recognition.rs");
  assert.equal(inference.match(/const MODEL_HASH: &str = "([^"]+)"/)?.[1], recognition.sha256);
  assert.equal(Number(inference.match(/MODEL.len\(\) != (\d+)/)?.[1]), recognition.size);
});
