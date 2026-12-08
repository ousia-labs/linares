import {describe, expect, it} from "vitest";
import ts from "typescript";
import {languageNames, translator, translations, type Language} from "./i18n";

const components = import.meta.glob<string>("./**/*.tsx", { query: "?raw", import: "default", eager: true });

describe("interface translations", () => {
  it("covers every supported language and preserves every placeholder", () => {
    const placeholders = (value: string) => value.match(/\{\w+\}/g)?.sort() ?? [];
    expect(Object.keys(translations).sort()).toEqual(Object.keys(languageNames).filter(code => code !== "en").sort());
    for (const catalogue of Object.values(translations)) {
      expect(Object.keys(catalogue).sort()).toEqual(Object.keys(translations.es).sort());
      for (const [source, value] of Object.entries(catalogue)) {
        expect(value.trim()).not.toBe("");
        expect(placeholders(value)).toEqual(placeholders(source));
      }
    }
  });

  it("covers literal UI translation calls and dialog labels", () => {
    for (const text of Object.values(components)) {
      const source = ts.createSourceFile("component.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && node.expression.getText(source) === "t") {
          const argument = node.arguments[0];
          if (argument && ts.isStringLiteral(argument)) expect(Object.prototype.hasOwnProperty.call(translations.es, argument.text), argument.text).toBe(true);
        }
        if (ts.isJsxAttribute(node) && node.name.getText(source) === "title" && node.initializer && ts.isStringLiteral(node.initializer)) {
          expect(Object.prototype.hasOwnProperty.call(translations.es, node.initializer.text), node.initializer.text).toBe(true);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  });

  it("interpolates without translating tags, notation or unknown diagnostics", () => {
    expect(translator("en")("Open position {number}", {number: 2})).toBe("Open position 2");
    expect(translator("es")("Remove tag {tag}", {tag: "Club night"})).toBe("Quitar etiqueta Club night");
    expect(translator("ca")("Square {square}", {square: "e4"})).toBe("Casella e4");
    for (const [language, expected] of [["de", "Feld e4"], ["fr", "Case e4"], ["it", "Casa e4"], ["pt", "Casa e4"]] as const) {
      expect(translator(language)("Square {square}", {square: "e4"})).toBe(expected);
    }
    for (const language of Object.keys(languageNames) as Language[]) {
      expect(translator(language)("1. e4 e5")).toBe("1. e4 e5");
      expect(translator(language)("HTTP 503")).toBe("HTTP 503");
      expect(translator(language)("constructor")).toBe("constructor");
      expect(translator(language)("toString")).toBe("toString");
      expect(translator(language)("Best move: {move}", {move: "O-O-O"})).toContain("O-O-O");
      expect(translator(language)("Remove tag {tag}", {tag: "Club night"})).toContain("Club night");
    }
  });
});
