import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const {recognition} = JSON.parse(readFileSync(path.join(root, "third-party/runtime-assets.json"), "utf8"));
const cachedModel = path.join(root, ".local/recognition/model.onnx");
const digest = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const withModel = {skip: !existsSync(cachedModel) && "Run recognition:prepare -- --download for cached-model integration checks."};

function project(t) {
  const directory = mkdtempSync(path.join(tmpdir(), "lucena-setup-"));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  cpSync(path.join(root, "scripts/prepare-recognition.mjs"), path.join(directory, "scripts/prepare-recognition.mjs"));
  cpSync(path.join(root, "third-party"), path.join(directory, "third-party"), {recursive: true});
  return directory;
}

function run(directory, args = [], source) {
  const env = {...process.env};
  delete env.CHESSQ_MODEL_DIR;
  if (source) env.CHESSQ_MODEL_DIR = source;
  return spawnSync(process.execPath, [path.join(directory, "scripts/prepare-recognition.mjs"), ...args], {cwd: tmpdir(), env, encoding: "utf8", timeout: 10000});
}

test("a missing cache explains standalone setup instead of reaching into a sibling repo", t => {
  const result = run(project(t));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /recognition:prepare -- --download/);
});

test("both size and checksum are verified before importing a model", t => {
  const directory = project(t), source = path.join(directory, "import");
  mkdirSync(source);
  for (const bytes of [Buffer.from("invalid"), Buffer.alloc(recognition.size)]) {
    writeFileSync(path.join(source, "model.onnx"), bytes);
    const result = run(directory, [], source);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not match the pinned/);
    assert.equal(existsSync(path.join(directory, ".local/recognition/model.onnx")), false);
  }
});

test("an imported model works offline after its source is removed, with local notices", withModel, t => {
  const directory = project(t), source = path.join(directory, "import");
  cpSync(cachedModel, path.join(source, "model.onnx"));
  let result = run(directory, [], source);
  assert.equal(result.status, 0, result.stderr);
  const model = path.join(directory, ".local/recognition/model.onnx");
  assert.equal(digest(model), digest(cachedModel));
  const modified = statSync(model).mtimeMs;
  rmSync(source, {recursive: true});
  result = run(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(statSync(model).mtimeMs, modified);
  for (const name of ["LICENSE", "NOTICE", "LICENSE-DINOv2"]) {
    assert.deepEqual(readFileSync(path.join(directory, "src-tauri/resources/recognition-notices", name)), readFileSync(path.join(root, "third-party/chessq", name)));
  }
  mkdirSync(source);
  writeFileSync(path.join(source, "model.onnx"), "bad replacement");
  assert.notEqual(run(directory, [], source).status, 0);
  assert.equal(digest(model), digest(cachedModel));
});

test("optional mobile photos use only the local fixture directory", withModel, t => {
  const directory = project(t);
  cpSync(cachedModel, path.join(directory, ".local/recognition/model.onnx"));
  assert.match(run(directory, ["--test-fixtures"]).stderr, /Optional photo fixtures missing/);
  const fixtures = path.join(directory, ".local/recognition-fixtures");
  const samples = ["wood_oblique_01.jpg", "plastic_midgame.jpg"].map(name => ({image: `private/images/${name}`, expected_piece_placement_fen: "8/8/8/8/8/8/8/8"}));
  mkdirSync(path.join(fixtures, "private/images"), {recursive: true});
  for (const sample of samples) writeFileSync(path.join(fixtures, sample.image), "fixture bytes");
  writeFileSync(path.join(fixtures, "pipeline_samples.json"), JSON.stringify({samples}));
  const result = run(directory, ["--test-fixtures"]);
  assert.equal(result.status, 0, result.stderr);
  for (const relative of ["src-tauri/gen/android/app/src/androidTest/assets/recognition", "src-tauri/gen/apple/TestFixtures/recognition"]) {
    const assets = path.join(directory, relative);
    assert.equal(JSON.parse(readFileSync(path.join(assets, "samples.json"))).length, 2);
    for (const sample of samples) assert.equal(readFileSync(path.join(assets, path.basename(sample.image)), "utf8"), "fixture bytes");
  }
  samples[0].image = "../../../wood_oblique_01.jpg";
  writeFileSync(path.join(fixtures, "pipeline_samples.json"), JSON.stringify({samples}));
  assert.match(run(directory, ["--test-fixtures"]).stderr, /must be inside/);
});
