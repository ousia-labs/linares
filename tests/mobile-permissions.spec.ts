import {test, expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("mobile camera remains available without speech permissions", async ({page}) => {
  const manifest = await readFile("src-tauri/gen/android/app/src/main/AndroidManifest.xml", "utf8");
  const plist = await readFile("src-tauri/gen/apple/explore_iOS/Info.plist", "utf8");
  const declarations = await page.evaluate(({manifest, plist}) => {
    const parser = new DOMParser();
    const android = parser.parseFromString(manifest, "application/xml");
    const ios = parser.parseFromString(plist, "application/xml");
    const names = (selector: string) => Array.from(android.querySelectorAll(selector), el => el.getAttributeNS("http://schemas.android.com/apk/res/android", "name"));
    return {permissions: names("uses-permission"), actions: names("queries action"), keys: Array.from(ios.querySelectorAll("key"), el => el.textContent)};
  }, {manifest, plist});
  expect(declarations.permissions).not.toContain("android.permission.RECORD_AUDIO");
  expect(declarations.actions).not.toContain("android.speech.RecognitionService");
  expect(declarations.actions).toContain("android.media.action.IMAGE_CAPTURE");
  expect(declarations.keys).not.toContain("NSMicrophoneUsageDescription");
  expect(declarations.keys).not.toContain("NSSpeechRecognitionUsageDescription");
  expect(declarations.keys).toContain("NSCameraUsageDescription");
  expect(declarations.keys).toContain("NSPhotoLibraryUsageDescription");
});
