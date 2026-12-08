import {execFileSync} from "node:child_process";
import {copyFileSync, existsSync, mkdirSync, readFileSync, rmSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import path from "node:path";

const {arasan} = JSON.parse(readFileSync(new URL("../third-party/runtime-assets.json", import.meta.url), "utf8"));
const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, ".local/arasan-src");
const {commit} = arasan;
const network = arasan.network.file;
const sha256 = arasan.network.sha256;
const ndk = process.env.NDK_HOME;
if (!ndk) throw new Error("Set NDK_HOME to the Android NDK installation.");
const host = process.platform === "darwin" ? "darwin-x86_64" : "linux-x86_64";
const compiler = path.join(ndk, "toolchains/llvm/prebuilt", host, "bin/aarch64-linux-android28-clang++");
if (!existsSync(compiler)) throw new Error(`Missing NDK compiler: ${compiler}`);
mkdirSync(path.dirname(source), {recursive: true});
const run = (command, args, cwd = root) => execFileSync(command, args, {cwd, stdio: "inherit"});
if (!existsSync(source)) run("git", ["clone", "--depth", "1", "--branch", arasan.tag, arasan.repository, source]);
if (execFileSync("git", ["rev-parse", "HEAD"], {cwd: source, encoding: "utf8"}).trim() !== commit) throw new Error(`Arasan checkout does not match the pinned ${arasan.tag} commit.`);
if (!existsSync(path.join(source, "src/syzygy/src/tbprobe.c"))) run("git", ["submodule", "update", "--init", "--depth", "1", "src/syzygy"], source);
// The upstream explicit -lstdc++ overrides the NDK's static C++ runtime selection.
const patch = path.join(root, "scripts/arasan-android.patch");
try { execFileSync("git", ["apply", "--reverse", "--check", patch], {cwd: source, stdio: "ignore"}); }
catch { run("git", ["apply", patch], source); }
const weights = path.join(source, "network", network);
const bytes = readFileSync(weights);
if (bytes.length !== arasan.network.size || createHash("sha256").update(bytes).digest("hex") !== sha256) throw new Error("Arasan network checksum mismatch.");
const output = path.join(root, ".local/arasan-android-api28");
rmSync(path.join(output, "bin/libarasan.so"), {force: true});
run("make", ["-j4", "BUILD_TYPE=neon", "ARCH=aarch64", "OSTYPE=linux", `CC=${compiler}`, `BUILD=${output}/obj`, `EXPORT=${output}/bin`, `PROFILE=${output}/profile`, `PROF_DATA=${output}/profile-data`, "EXE=libarasan.so", "CXXLIB=", "LIBS=-lm", "SMPLIB=", "CXXFLAGS=-fPIE -D_64BIT", "LDFLAGS=-static-libstdc++ -pie -Wl,-s -Wl,-z,max-page-size=16384 -Wl,-z,common-page-size=16384"], path.join(source, "src"));
const elf = execFileSync(path.join(path.dirname(compiler), "llvm-readelf"), ["-d", "-l", path.join(output, "bin/libarasan.so")], {encoding: "utf8"});
if (elf.includes("libc++_shared.so") || elf.split("\n").filter(line => /^\s+LOAD\s/.test(line)).some(line => !line.endsWith("0x4000"))) throw new Error("Engine must have a static C++ runtime and 16 KiB alignment.");
const main = path.join(root, "src-tauri/gen/android/app/src/main");
mkdirSync(path.join(main, "jniLibs/arm64-v8a"), {recursive: true});
mkdirSync(path.join(main, "assets/arasan"), {recursive: true});
copyFileSync(path.join(output, "bin/libarasan.so"), path.join(main, "jniLibs/arm64-v8a/libarasan.so"));
copyFileSync(weights, path.join(main, "assets/arasan", network));
copyFileSync(path.join(source, "LICENSE"), path.join(main, "assets/arasan/LICENSE"));
copyFileSync(path.join(source, "src/syzygy/LICENSE"), path.join(main, "assets/arasan/syzygy-LICENSE"));
console.log("Android ARM64 engine and matching network prepared.");
