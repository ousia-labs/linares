import { test, expect, position, dragSheet } from "./fixtures";
import { mockNative } from "./mock-native";

test("settings uses one sheet with Back, and dismisses only a deliberate downward drag", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  for (const [pageName, row] of [["Model", "Model: Test model"], ["Language", "Language: English"]]) {
    await page.getByRole("button", {name: row, exact: true}).click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(page.getByRole("dialog", {name: pageName, exact: true})).toBeFocused();
    await page.getByRole("button", {name: "Back to settings"}).click();
    await expect(page.getByRole("dialog", {name: "Settings", exact: true})).toBeVisible();
  }
  expect(await page.evaluate(() => (window as any).ipcCalls.some((c: any) => c.cmd === "save_settings"))).toBe(false);
  for (const [dx, dy, cancel] of [[0, 40, false], [100, 120, false], [0, 120, true]] as const) {
    await dragSheet(page, dx, dy, cancel);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCSS("transform", "none");
  }
  await page.getByRole("button", {name: "Language: English", exact: true}).click();
  await dragSheet(page, 0, 120);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await expect(page.getByRole("dialog", {name: "Settings", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Model: Test model", exact: true}).click();
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const platform of ["ios", "android"]) for (const appearance of ["light", "dark"] as const) {
  test(`${platform} follows ${appearance} system appearance and ignores the saved app choice`, async ({page}) => {
    await mockNative(page, true);
    const saved: "light" | "dark" = appearance === "light" ? "dark" : "light";
    await page.emulateMedia({colorScheme: appearance});
    await page.addInitScript(({platform, saved}) => {
      window.__LINARES_PLATFORM__ = platform;
      (window as any).testPlatform = platform;
      (window as any).nativeSplash = true;
      localStorage.setItem("linares.appearance", saved);
    }, {platform, saved});
    await page.goto("/");
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    await expect(page.getByRole("group", {name: "Appearance", exact: true})).toHaveCount(0);
    await expect(page.getByRole("group", {name: "Board colour", exact: true})).toBeVisible();
    for (const mode of [appearance, saved, appearance]) {
      await page.emulateMedia({colorScheme: mode});
      await expect(page.locator("html")).toHaveAttribute("data-appearance", mode);
      await expect(page.locator(".ios-app")).toHaveCSS("background-color", mode === "dark" ? "rgb(44, 44, 44)" : "rgb(244, 244, 240)");
    }
    await page.reload();
    await expect(page.getByRole("button", {name: "New position", exact: true})).toBeEnabled();
    await expect(page.locator("html")).toHaveAttribute("data-appearance", appearance);
    expect(await page.evaluate(() => localStorage.getItem("linares.appearance"))).toBe(saved);
    expect(await page.evaluate(() => (window as any).ipcCalls.some((call: any) => call.cmd === "set_appearance"))).toBe(false);
  });
}

test("desktop keeps a manual appearance choice across system changes and reloads", async ({page}) => {
  await mockNative(page, true);
  await page.emulateMedia({colorScheme: "light"});
  await page.addInitScript(() => { window.__LINARES_PLATFORM__ = "macos"; });
  await page.goto("/");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await page.getByRole("radio", {name: "Dark", exact: true}).check();
  for (const mode of ["dark", "light"] as const) {
    await page.emulateMedia({colorScheme: mode});
    await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  }
  await page.reload();
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await expect(page.getByRole("radio", {name: "Dark", exact: true})).toBeChecked();
  await expect.poll(() => page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "set_appearance").at(-1)?.args.dark)).toBe(true);
});

test("iOS uses its native launch handoff and enables the embedded engine", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => { (window as any).iosBuild = true; (window as any).nativeSplash = true; });
  await page.goto("/");
  await expect(page.getByRole("button", {name: "New position", exact: true})).toBeEnabled();
  await expect(page.locator(".launch-splash")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any).ipcCalls.filter((call: any) => call.cmd === "finish_launch").length)).toBe(1);
  await position(page, "t1").click();
  await page.getByRole("button", {name: "Explore starting position"}).click();
  await expect(page.getByRole("button", {name: "Show best move", exact: true})).toBeEnabled();
  await expect(page.getByRole("img", {name: "Evaluation: +0.35", exact: true})).toBeVisible();
});

for (const locale of [
  {code: "es", name: "Español", settings: "Ajustes", close: "Cerrar", dark: "Oscuro", light: "Claro", blue: "Azul", newPosition: "Nueva posición", setup: "Configurar posición", edit: "Configurar", clear: "Vaciar tablero", apply: "Aplicar posición", tags: "Etiquetas", findTags: "Nueva etiqueta", addTag: "Añadir etiqueta", done: "Listo", start: "Iniciar nuevo análisis", question: "Pregunta sobre esta posición", send: "Enviar mensaje", thinking: "Analizando la posición", stop: "Detener respuesta", removeTag: "Quitar etiqueta Club night", error: "Posición no válida: falta el rey blanco."},
  {code: "ca", name: "Català", settings: "Configuració", close: "Tanca", dark: "Fosc", light: "Clar", blue: "Blau", newPosition: "Nova posició", setup: "Configura la posició", edit: "Configura", clear: "Buida el tauler", apply: "Aplica la posició", tags: "Etiquetes", findTags: "Etiqueta nova", addTag: "Afegeix una etiqueta", done: "Fet", start: "Inicia una nova anàlisi", question: "Pregunta sobre aquesta posició", send: "Envia el missatge", thinking: "Analitzant la posició", stop: "Atura la resposta", removeTag: "Elimina l'etiqueta Club night", error: "Posició no vàlida: falta el rei blanc."},
]) {
  test(`${locale.code} localizes all screens immediately and survives reopening`, async ({page}) => {
    await mockNative(page);
    await page.goto("/");
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    await page.getByRole("button", {name: "Language: English", exact: true}).click();
    await page.getByRole("radio", {name: locale.name, exact: true}).click();
    const sheet = page.getByRole("dialog", {name: locale.settings, exact: true});
    await expect(page.locator("html")).toHaveAttribute("lang", locale.code);
    const colours = sheet.locator(".board-colour-option");
    await expect(colours).toHaveCount(2);
    expect(await colours.allTextContents()).toEqual(["", ""]);
    await expect(colours.nth(0)).toHaveCSS("background-color", "rgb(95, 121, 95)");
    await expect(colours.nth(1)).toHaveCSS("background-color", "rgb(0, 122, 145)");
    await sheet.getByRole("radio", {name: locale.blue, exact: true}).click();
    await expect(sheet.getByRole("radio", {name: locale.blue, exact: true})).toBeChecked();
    for (const width of [320, 430]) {
      await page.setViewportSize({width, height: 844});
      for (const mode of [locale.light, locale.dark]) {
        await sheet.getByRole("radio", {name: mode, exact: true}).click();
        expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.screenshot({path: `.local/screenshots/settings-${locale.code}-${width}-${mode}.png`});
      }
    }
    await sheet.getByRole("button", {name: locale.close, exact: true}).click();
    await page.getByRole("button", {name: locale.newPosition, exact: true}).click();
    await page.getByRole("button", {name: locale.setup, exact: true}).click();
    await page.getByRole("button", {name: locale.edit, exact: true}).click();
    await page.getByRole("button", {name: locale.clear, exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Jugar" : "Juga", exact: true}).click();
    await expect(page.getByRole("alert")).toContainText(locale.error);
    await page.getByRole("button", {name: locale.code === "es" ? "Posición inicial" : "Posició inicial", exact: true}).click();
    await expect(page.getByRole("button", {name: locale.start, exact: true})).toBeVisible();
    await page.getByRole("button", {name: locale.code === "es" ? "Quitar pieza" : "Elimina la peça", exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Casilla a2" : "Casella a2", exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Jugar" : "Juga", exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Continuar" : "Continua", exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Juegan blancas" : "Juguen blanques", exact: true}).click();
    const castling = page.getByRole("group", {name: locale.code === "es" ? "Enroque: selecciona todas las opciones que correspondan" : "Enroc: selecciona totes les opcions que corresponguin", exact: true});
    await expect(castling.getByRole("checkbox")).toHaveCount(4);
    await expect(castling.locator("input:checked")).toHaveCount(0);
    await page.getByRole("checkbox", {name: locale.code === "es" ? "La posición y la orientación son correctas" : "La posició i l'orientació són correctes"}).check();
    await page.getByRole("button", {name: locale.start, exact: true}).click();
    await page.getByRole("button", {name: locale.code === "es" ? "Volver a las posiciones" : "Torna a les posicions", exact: true}).click();
    await page.locator(".position-open").first().click({button: "right"});
    await page.getByRole("textbox", {name: locale.findTags}).fill("Club night");
    await page.getByRole("button", {name: locale.addTag, exact: true}).click();
    await expect(page.getByRole("button", {name: locale.removeTag, exact: true})).toBeVisible();
    await page.getByRole("button", {name: locale.close, exact: true}).click();
    await page.locator(".position-open").first().click();
    await page.getByPlaceholder(locale.question).fill("Why?");
    await page.evaluate(() => {(window as any).deferReply = true;});
    await page.getByRole("button", {name: locale.send, exact: true}).click();
    await expect(page.locator(".thinking")).toHaveText("");
    await expect(page.locator(".thinking")).toHaveAccessibleName(locale.code === "es" ? "Pensando" : "Pensant");
    await page.getByRole("button", {name: locale.stop, exact: true}).click();
    await expect(page.getByRole("button", {name: locale.send, exact: true})).toBeVisible();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", locale.code);
    await page.getByRole("button", {name: locale.settings, exact: true}).click();
    await expect(sheet.getByRole("button", {name: `Idioma: ${locale.name}`, exact: true})).toBeVisible();
    await sheet.getByRole("button", {name: `Idioma: ${locale.name}`, exact: true}).click();
    await page.getByRole("radio", {name: "English", exact: true}).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", {name: "Language: English", exact: true})).toBeVisible();
  });
}

test("failed language saves restore the interface and stored preference", async ({page}) => {
  await mockNative(page);
  await page.goto("/");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await page.getByRole("button", {name: "Language: English", exact: true}).click();
  await page.evaluate(() => {(window as any).failSettings = true;});
  await page.getByRole("radio", {name: "Español", exact: true}).click();
  await expect(page.getByRole("dialog", {name: "Settings"}).getByRole("alert")).toContainText("Could not save settings");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", {name: "Language: English", exact: true})).toBeVisible();
});

test("delayed sign-in preserves preferences and blocks overlapping edits", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => { Object.assign(window, {signedOut: true, deferLogin: true}); });
  await page.goto("/");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await page.getByRole("radio", {name: "Blue", exact: true}).check();
  await expect(page.getByRole("radio", {name: "Blue", exact: true})).toBeEnabled();
  await page.getByRole("button", {name: "Connect ChatGPT", exact: true}).click();
  await expect(page.getByRole("radio", {name: "Green", exact: true})).toBeDisabled();
  await expect(page.getByRole("button", {name: "Language: English", exact: true})).toBeDisabled();
  await expect(page.getByRole("button", {name: "Connect ChatGPT", exact: true})).toBeDisabled();
  await page.evaluate(() => (window as any).finishSignIn());
  await expect(page.getByRole("button", {name: "Disconnect ChatGPT", exact: true})).toBeEnabled();
  await expect(page.locator(".ios-app")).toHaveAttribute("data-theme", "blue");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("test-settings")!))).toMatchObject({theme: "blue", model: "test-model", outputLanguage: "en"});
  await page.reload();
  await expect(page.locator(".ios-app")).toHaveAttribute("data-theme", "blue");
});

test("account actions wait for a settings save, and failed sign-in unlocks preferences", async ({page}) => {
  await mockNative(page);
  await page.addInitScript(() => { Object.assign(window, {signedOut: true, deferSettings: true, failLogin: true}); });
  await page.goto("/");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await page.getByRole("radio", {name: "Blue", exact: true}).check();
  await expect(page.getByRole("button", {name: "Connect ChatGPT", exact: true})).toBeDisabled();
  await page.evaluate(() => { (window as any).finishSettings(); (window as any).deferSettings = false; });
  await page.getByRole("button", {name: "Connect ChatGPT", exact: true}).click();
  await expect(page.getByRole("alert")).toHaveText("Sign-in failed");
  await expect(page.getByRole("radio", {name: "Green", exact: true})).toBeEnabled();
  await page.getByRole("radio", {name: "Green", exact: true}).check();
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("test-settings")!).theme)).toBe("green");
});
