import {copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import path from "node:path";

const {recognition} = JSON.parse(readFileSync(new URL("../third-party/runtime-assets.json", import.meta.url), "utf8"));
const root = fileURLToPath(new URL("../", import.meta.url));
const destination = path.join(root, ".local/recognition");
const modelPath = path.join(destination, "model.onnx");
const sourcePath = process.env.CHESSQ_MODEL_DIR ? path.resolve(process.env.CHESSQ_MODEL_DIR, "model.onnx") : modelPath;
const modelUrl = `${recognition.repository}/resolve/${recognition.commit}/${recognition.file}`;
let model;
if (process.argv.includes("--download")) {
  const response = await fetch(modelUrl, {signal: AbortSignal.timeout(120000)});
  if (!response.ok) throw new Error(`ChessQ download failed: HTTP ${response.status}`);
  model = Buffer.from(await response.arrayBuffer());
} else {
  if (!existsSync(sourcePath)) throw new Error("ChessQ model missing. Run npm run recognition:prepare -- --download, or set CHESSQ_MODEL_DIR to a folder containing the pinned model.onnx.");
  model = readFileSync(sourcePath);
}
if (model.length !== recognition.size || createHash("sha256").update(model).digest("hex") !== recognition.sha256) {
  throw new Error("ChessQ model does not match the pinned V6 INT8 release.");
}
const notices = path.join(root, "src-tauri/resources/recognition-notices");
mkdirSync(destination, {recursive: true});
mkdirSync(notices, {recursive: true});
if (sourcePath !== modelPath || process.argv.includes("--download")) {
  const temporary = `${modelPath}.${process.pid}.tmp`;
  writeFileSync(temporary, model);
  renameSync(temporary, modelPath);
}
for (const name of ["LICENSE", "NOTICE", "LICENSE-DINOv2"]) copyFileSync(path.join(root, "third-party/chessq", name), path.join(notices, name));
for (const name of ["LICENSE", "ThirdPartyNotices.txt"]) copyFileSync(path.join(root, "third-party/onnxruntime", name), path.join(notices, `ONNXRUNTIME-${name}`));
if (process.argv.includes("--test-fixtures")) {
  const source = path.join(root, ".local/recognition-fixtures");
  if (!existsSync(path.join(source, "pipeline_samples.json"))) throw new Error("Optional photo fixtures missing. Restore .local/recognition-fixtures before using --test-fixtures.");
  const suite = JSON.parse(readFileSync(path.join(source, "pipeline_samples.json"), "utf8"));
  const samples = suite.samples.filter(sample => ["wood_oblique_01.jpg", "plastic_midgame.jpg"].includes(path.basename(sample.image)));
  if (samples.length !== 2) throw new Error("Missing recognition test photos.");
  for (const relative of ["src-tauri/gen/android/app/src/androidTest/assets/recognition", "src-tauri/gen/apple/TestFixtures/recognition"]) {
    const fixtures = path.join(root, relative);
    mkdirSync(fixtures, {recursive: true});
    for (const sample of samples) {
      const image = path.resolve(source, sample.image);
      if (!image.startsWith(`${source}${path.sep}`)) throw new Error("Recognition test photo must be inside .local/recognition-fixtures.");
      copyFileSync(image, path.join(fixtures, path.basename(image)));
    }
    writeFileSync(path.join(fixtures, "samples.json"), JSON.stringify(samples.map(sample => ({image: path.basename(sample.image), placement: sample.expected_piece_placement_fen}))));
  }
}
console.log("Pinned ChessQ model and noncommercial model notices prepared for local inference.");
