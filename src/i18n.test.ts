import {describe, expect, it} from "vitest";
import ts from "typescript";
import {translator, translations} from "./i18n";

const components = import.meta.glob<string>("./**/*.tsx", { query: "?raw", import: "default", eager: true });

describe("interface translations", () => {
  it("includes both translations and preserves every placeholder", () => {
    const placeholders = (value: string) => value.match(/\{\w+\}/g)?.sort() ?? [];
    for (const [source, variants] of Object.entries(translations)) {
      expect(variants).toHaveLength(2);
      for (const value of variants) {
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
          if (argument && ts.isStringLiteral(argument)) expect(Object.prototype.hasOwnProperty.call(translations, argument.text), argument.text).toBe(true);
        }
        if (ts.isJsxAttribute(node) && node.name.getText(source) === "title" && node.initializer && ts.isStringLiteral(node.initializer)) {
          expect(Object.prototype.hasOwnProperty.call(translations, node.initializer.text), node.initializer.text).toBe(true);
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
    expect(translator("ca")("1. e4 e5")).toBe("1. e4 e5");
    expect(translator("es")("HTTP 503")).toBe("HTTP 503");
  });
});
