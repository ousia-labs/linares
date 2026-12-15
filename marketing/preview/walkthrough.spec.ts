// Run from the repo root: npx playwright test -c marketing/preview
// This captures the app with local sample data. No production service or account is used.
import {test, expect} from "@playwright/test";
import {Chess} from "chess.js";
import {fileURLToPath} from "node:url";
import {mockNative} from "../../tests/mock-native";
import {readFile} from "node:fs/promises";

// Gukesh–Sindarov, 2026 World Championship, game 6, after 13.Be3.
// https://worldchampionship.fide.com/news/game-6-sindarov-strikes-again-with-a-spectacular-victory-MCWWXCTWPQJ5HF5G2QD3GKIFBBOI
const chess = new Chess();
chess.loadPgn("1. e4 c5 2. Nf3 g6 3. d4 cxd4 4. Qxd4 Nf6 5. e5 Nc6 6. Qa4 Nd5 7. Bd2 Bg7 8. Nc3 Nb6 9. Qf4 O-O 10. O-O-O f6 11. exf6 Rxf6 12. Qg3 d5 13. Be3");
const fen = chess.fen();
const squares = chess.board().flat().reverse().map(piece => !piece ? "." : piece.color === "w" ? piece.type.toUpperCase() : piece.type);
const line = ["Rxf3", "Qxf3", "d4"].map(san => chess.move(san).lan);
const variation = "[13... Rxf3 14. Qxf3 d4](#variation=" + line.join(",") + ")";
const output = fileURLToPath(new URL("../../.local/marketing/screens/", import.meta.url));

const copy = {
  en: [
    "Why give up my rook?",
    "The knight on f3 guards d4. Taking it also frees your bishop on g7.",
    "Your bishop now backs the pawn on d4, which forks the knight on c3 and the bishop on e3.",
    "That buys you time to attack White’s king.",
  ],
  es: [
    "¿Por qué sacrificar la torre?",
    "El caballo de f3 controla d4. Al capturarlo, también liberas tu alfil de g7.",
    "Tu alfil protege al peón de d4, que ataca a la vez al caballo de c3 y al alfil de e3.",
    "Así ganas tiempo para atacar al rey blanco.",
  ],
  ca: [
    "Per què sacrificar la torre?",
    "El cavall de f3 controla d4. En capturar-lo, també alliberes l’alfil de g7.",
    "L’alfil protegeix el peó de d4, que ataca alhora el cavall de c3 i l’alfil d’e3.",
    "Així guanyes temps per atacar el rei blanc.",
  ],
  de: [
    "Warum den Turm opfern?",
    "Der Springer auf f3 deckt d4. Schlägst du ihn, wird dein Läufer auf g7 frei.",
    "Er deckt jetzt den Bauern auf d4, der den Springer auf c3 und den Läufer auf e3 angreift.",
    "So gewinnst du Zeit für den Königsangriff.",
  ],
  fr: [
    "Pourquoi sacrifier ma tour ?",
    "Le cavalier en f3 contrôle d4. En le prenant, tu libères aussi ton fou en g7.",
    "Ton fou protège le pion en d4, qui attaque à la fois le cavalier en c3 et le fou en e3.",
    "Tu gagnes du temps pour attaquer le roi blanc.",
  ],
  it: [
    "Perché sacrificare la torre?",
    "Il cavallo in f3 controlla d4. Catturandolo, liberi anche il tuo alfiere in g7.",
    "Il tuo alfiere protegge il pedone in d4, che attacca sia il cavallo in c3 sia l’alfiere in e3.",
    "Così guadagni tempo per attaccare il re bianco.",
  ],
  pt: [
    "Porque devo sacrificar a torre?",
    "O cavalo em f3 controla d4. Ao capturá-lo, também libertas o teu bispo em g7.",
    "O bispo protege o peão em d4, que ataca tanto o cavalo em c3 como o bispo em e3.",
    "Ganhas tempo para atacar o rei branco.",
  ],
} as const;

for (const language of Object.keys(copy) as (keyof typeof copy)[]) {
  test("Game 6 · " + language, async ({page}) => {
    const [question, idea, explanation, payoff] = copy[language];
    const catalogue = language === "en" ? {} : JSON.parse(await readFile(new URL("../../src/locales/" + language + ".json", import.meta.url), "utf8"));
    const t = (name: string) => catalogue[name] ?? name;
    const button = (name: string) => page.getByRole("button", {name: t(name), exact: true});
    async function capture(stage: string) {
      if (stage !== "photo") await expect(page.locator(".position-heading")).toHaveText("");
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => img.decode()));
      });
      await page.screenshot({path: output + language + "-" + stage + ".png", animations: "disabled"});
      const clipped = await page.locator(".photo-review .screen-title, .variation-moves, .timeline").evaluateAll(els =>
        els.filter(el => el.scrollWidth > el.clientWidth + 1 || (el.classList.contains("timeline") && el.scrollHeight > el.clientHeight + 1))
          .map(el => el.textContent));
      expect.soft(clipped, language + " " + stage).toEqual([]);
    }

    await page.addInitScript(({language, squares, answer, move}) => {
      sessionStorage.setItem("test-settings", JSON.stringify({
        enginePath: "/test/arasan", model: "test-model", outputLanguage: language, theme: "blue", showBestMove: true,
      }));
      Object.assign(window, {
        testPlatform: "android", recognitionSquares: squares, responseText: answer,
        // Published equal evaluation with accurate play. The game continuation is an example.
        hintMove: move, analysisLines: [{rank: 1, scoreType: "cp", score: 0, bound: null, pv: [move], san: ["Rxf3"]}],
      });
    }, {language, squares, answer: [idea, variation, explanation, payoff].join("\n\n"), move: line[0]});
    await mockNative(page, true, fen, language);
    await page.goto("/");
    await expect(page.locator(".ios-app")).not.toHaveAttribute("inert");

    // Give the photo review a board diagram of the very same position, seen from Black.
    const diagram = await page.evaluate(squares => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      ctx.font = "56px 'Apple Symbols', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      squares.forEach((piece, i) => {
        const col = i % 8, row = Math.floor(i / 8);
        ctx.fillStyle = (col + row) % 2 ? "#aa7954" : "#f4e3bf";
        ctx.fillRect(col * 64, row * 64, 64, 64);
        if (piece === ".") return;
        const type = "kqrbnp".indexOf(piece.toLowerCase());
        const x = col * 64 + 32, y = row * 64 + 33;
        const white = piece === piece.toUpperCase();
        ctx.fillStyle = white ? "#fff" : "#201a14";
        ctx.fillText(String.fromCodePoint(0x265a + type), x, y);
        ctx.fillStyle = "#201a14";
        if (white) ctx.fillText(String.fromCodePoint(0x2654 + type), x, y);
      });
      return canvas.toDataURL().split(",")[1];
    }, squares);
    await page.getByTestId("library-photo-input").setInputFiles({
      name: "game-6.png", mimeType: "image/png", buffer: Buffer.from(diagram, "base64"),
    });
    const firstSquare = page.getByTestId("photo-board").locator("[data-square]").first();
    await expect(firstSquare).toHaveAttribute("data-square", "h1");
    await expect(button("Black to move")).toBeVisible();
    await capture("photo");
    await button("Black to move").click();
    await expect(button("Confirm position")).toBeVisible();
    await button("Close board").click();

    // A photograph has no move counter. Use the full game FEN for correctly numbered lines.
    await button("New position").click();
    await page.getByRole("button", {name: t("Set up position")}).click();
    await button("Paste FEN").click();
    await page.getByRole("textbox", {name: t("Paste FEN")}).fill(fen);
    await button("Load position").click();
    await button("Flip board").click();
    await button("Continue").click();
    await expect(page.getByLabel(t("Position title"))).toHaveValue("");
    await button("Save position").click();
    await expect(page.locator(".board-files span")).toHaveText([..."hgfedcba"]);
    await page.locator(".composer textarea").fill(question);
    await button("Send message").click();
    const link = page.locator(".variation-link");
    await expect(link).toHaveText("13... Rxf3 14. Qxf3 d4");
    await expect(page.locator(".thinking")).toHaveCount(0);
    await page.locator(".composer textarea").blur();
    await capture("chat");
    await link.click();
    const board = page.getByTestId("chessboard");
    await expect(board).toHaveAttribute("data-fen", fen);
    await button("Save variation").click();
    await expect(button("Variation saved")).toBeVisible();
    await page.locator(".variation-moves button").last().click();
    await expect(board).toHaveAttribute("data-fen", chess.fen());
    await button("Close board").click();
    await page.locator(".position-marker").click();
    await page.locator(".board-tags-button").click();
    await page.locator(".saved-variation-preview").click();
    await expect(board).toHaveAttribute("data-fen", fen);
    await expect(page.locator(".evaluation-bar")).toHaveAttribute("data-orientation", "black");
    await expect(page.locator(".move-hint[data-from=f6][data-to=f3]")).toBeVisible();
    await capture("analysis");
  });
}
