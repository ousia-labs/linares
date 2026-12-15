import type { Page } from "@playwright/test";
import type { Analysis, Message, NativeCommands, PositionSnapshot, SavedVariation, Settings, Thread } from "../src/api";
import { start } from "./fixtures";

export async function mockNative(page: Page, empty = false, initialFen = start, initialLanguage: Settings["outputLanguage"] = "en") {
  await page.addInitScript(({start, empty, initialLanguage}) => {
    const w = window as any;
    const callbacks = new Map<number, (event: unknown) => void>();
    const listeners = new Map<number, number>();
    let next = 0;
    const endgame = "8/8/4k3/8/8/4K3/P7/R6r w - - 0 1";
    const italian = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 4";
    const study = "8/6k1/8/8/4K3/8/6P1/7R w - - 0 1";
    let threads: Thread[] = empty ? [] : [
      {id: "t1", fen: start, initialFen: start, playerSide: "white", tags: ["White", "Geneva 2026", "Tournament"], tagsUpdatedAt: 60, updatedAt: Date.now()},
      {id: "t2", fen: endgame, initialFen: endgame, playerSide: "white", tags: ["White", "Endgame", "Club night"], tagsUpdatedAt: 50, updatedAt: Date.now() - 86400000},
      {id: "t3", fen: italian, initialFen: italian, playerSide: "white", tags: ["White", "Opening", "Tournament"], tagsUpdatedAt: 40, updatedAt: Date.now() - 172800000},
      {id: "t4", fen: study, initialFen: study, playerSide: "white", tags: ["White", "Study", "To revisit"], tagsUpdatedAt: 30, updatedAt: Date.now() - 259200000},
    ];
    const messages: Record<string, Message[]> = Object.fromEntries(threads.map(thread => [thread.id, []]));
    const positions: Record<string, PositionSnapshot[]> = Object.fromEntries(threads.map(thread => [thread.id, []]));
    let settings: Settings = JSON.parse(sessionStorage.getItem("test-settings") || "null") ?? {enginePath: "/test/arasan", model: "test-model", outputLanguage: initialLanguage, theme: "green", showBestMove: false};
    const savedVariations: Record<string, SavedVariation[]> = JSON.parse(sessionStorage.getItem("test-variations") || "{}");
    let release: (() => void) | undefined;
    let cancelled = false;
    w.ipcCalls = [];
    w.pendingHints = [];
    w.pendingRecognition = [];
    const clone = <T>(value: T): T => structuredClone(value);
    const emit = (payload: unknown) => listeners.forEach(id => callbacks.get(id)?.({payload}));
    w.isTauri = true;
    const handlers: { [K in keyof NativeCommands]: (args: NativeCommands[K]["args"]) => NativeCommands[K]["result"] | Promise<NativeCommands[K]["result"]> } = {
      set_appearance: async () => {},
      finish_launch: async () => {},
      cancel_sign_in: async () => {},
      connect_chatgpt: async () => {
        if (w.deferLogin) await new Promise<void>(resolve => { w.finishSignIn = resolve; });
        if (w.failLogin) throw new Error("Sign-in failed");
        w.signedOut = false;
        return {connected: true, sharing: true, email: "test@example.com"};
      },
      disconnect_chatgpt: async () => { w.signedOut = true; },
      bootstrap: async () => {
        if (w.deferBootstrap) await new Promise<void>(resolve => { w.finishBootstrap = resolve; });
        if (w.failBootstrap) throw new Error("Could not load positions");
        return clone({threads, settings, platform: w.testPlatform ?? (w.iosBuild ? "ios" : "macos"), nativeSplash: w.nativeSplash ?? false, analysisAvailable: !w.analysisUnavailable, auth: {connected: !w.signedOut, sharing: !w.signedOut, email: w.signedOut ? null : "test@example.com"}, authError: null, dataDir: "/test/data"});
      },
      list_models: async () => {return [{id: "test-model", name: "Test model"}];},
      pick_library_photo: async () => {
        if (w.libraryError) throw new Error(w.libraryError);
        return w.libraryPhoto ?? null;
      },
      recognize_position: async () => {
          if (w.deferRecognition) await new Promise<void>(resolve => w.pendingRecognition.push(resolve));
          if (w.failRecognition) throw new Error("Photo recognition failed. Try another photo.");
          const squares = w.recognitionSquares ?? start.split(" ")[0].replace(/[1-8]/g, count => ".".repeat(Number(count))).replaceAll("/", "").split("");
          const placement = squares.includes("?") ? null : Array.from({length: 8}, (_, rank) => squares.slice(rank * 8, rank * 8 + 8).join("").replace(/\.+/g, (empty: string) => String(empty.length))).join("/");
          return clone({squares, scores: squares.map((piece: string) => piece === "?" ? 0 : .99), placement, timeMs: 350, previewImage: w.recognitionPreview});
        },
      save_settings: async (args) => {
          if (w.deferSettings) await new Promise<void>(resolve => { w.finishSettings = resolve; });
          if (w.failSettings) throw new Error("Could not save settings");
          settings = {...args};
          sessionStorage.setItem("test-settings", JSON.stringify(settings));
          return;
        },
      cancel_analysis: async () => {return;},
      analyze_position: async (args) => {
          if (w.failHints) throw new Error("Engine unavailable");
          const result: Analysis = {fen: w.analysisFen ?? args.request.fen, bestMove: w.hintMove ?? (args.request.fen.split(" ")[1] === "w" ? "g1f3" : "e7e5"), engine: "Test engine", lines: w.analysisLines ?? [{rank: 1, depth: 12, scoreType: "cp", score: 35, bound: null, pv: [], san: []}], scorePerspective: "white", timeMs: 700};
          if (w.deferHints) await new Promise<void>(resolve => w.pendingHints.push({requestId: args.requestId, resolve}));
          return result;
        },
      get_thread: async (args) => {
          const thread = threads.find(thread => thread.id === args.id);
          if (!thread) throw new Error("Position not found");
          return clone({thread, messages: messages[args.id], positions: positions[args.id]});
        },
      list_variations: async (args) => {
          if (w.failListVariations) throw new Error("Could not load variations");
          return clone(savedVariations[args.threadId] ?? []);
        },
      save_variation: async (args) => {
          if (w.failSaveVariation) throw new Error("Could not save variation");
          const rows = savedVariations[args.threadId] ??= [];
          const existing = rows.find(row => row.fen === args.fen && JSON.stringify(row.moves) === JSON.stringify(args.moves));
          if (existing) return clone(existing);
          const saved = {id: crypto.randomUUID(), fen: args.fen, moves: [...args.moves], createdAt: Date.now()};
          rows.unshift(saved);
          sessionStorage.setItem("test-variations", JSON.stringify(savedVariations));
          return clone(saved);
        },
      delete_variation: async (args) => {
          if (w.failDeleteVariation) throw new Error("Could not delete variation");
          savedVariations[args.threadId] = (savedVariations[args.threadId] ?? []).filter(row => row.id !== args.id);
          sessionStorage.setItem("test-variations", JSON.stringify(savedVariations));
          return;
        },
      create_thread: async (args) => {
          if (w.failCreate) throw new Error("Could not save analysis");
          const thread = {id: `new-${++next}`, title: args.title ?? "", fen: args.fen, initialFen: args.fen, playerSide: args.playerSide, tags: [...args.tags], tagsUpdatedAt: args.tags.length ? Date.now() : 0, updatedAt: Date.now()};
          threads.unshift(thread);
          messages[thread.id] = [];
          positions[thread.id] = [];
          return clone(thread);
        },
      update_thread: async (args) => {
          if (w.failUpdate) throw new Error("Could not save position");
          const thread = threads.find(item => item.id === args.id)!;
          if (args.title !== undefined) thread.title = args.title;
          if (!args.tags) return;
          if (args.tags.filter((tag: string) => tag !== "White" && tag !== "Black").length > 8 || new Set(args.tags).size !== args.tags.length || args.tags.some((tag: string) => tag.length > 32)) throw new Error("Use up to 8 unique tags of 1-32 characters.");
          if (JSON.stringify(thread.tags) !== JSON.stringify(args.tags)) thread.tagsUpdatedAt = Date.now();
          thread.tags = [...args.tags];
          thread.updatedAt = Date.now();
          return;
        },
      delete_thread: async (args) => {
          if (w.failDelete) throw new Error("Could not delete position");
          threads = threads.filter(thread => thread.id !== args.id);
          delete messages[args.id];
          delete positions[args.id];
          delete savedVariations[args.id];
          sessionStorage.setItem("test-variations", JSON.stringify(savedVariations));
          return;
        },
      stop_turn: async () => {cancelled = true; release?.(); return;},
      send_message: async (args) => {
          cancelled = false;
          const common = {turnId: crypto.randomUUID(), fen: args.fen, status: "completed", error: null, items: [], createdAt: Date.now(), usage: null};
          messages[args.threadId].push({...common, id: `${common.turnId}-user`, role: "user", content: args.text});
          const thread = threads.find(thread => thread.id === args.threadId)!;
          thread.fen = args.fen;
          const skip = args.text === "Thanks";
          const name = skip ? "no_search_needed" : "inspect_position";
          const toolArgs = JSON.stringify(skip ? {reason: "social_or_app", explanation: "Acknowledgment only."} : {fen: args.fen, moves: [], square: null});
          const result = skip ? {searchSkipped: true} : {fen: args.fen, turn: "white"};
          const items = [{type: "function_call", name, call_id: "check", arguments: toolArgs}, {type: "function_call_output", call_id: "check", output: JSON.stringify(result)}];
          emit({threadId: args.threadId, kind: "status", text: "Analyzing the position"});
          emit({threadId: args.threadId, kind: "tool", text: JSON.stringify({name, arguments: toolArgs, result})});
          const answer = w.responseText ?? (skip ? "You're welcome." : "The central pawns are still on their starting squares.");
          emit({threadId: args.threadId, kind: "delta", text: answer});
          if (w.deferReply) await new Promise<void>(resolve => {release = resolve;});
          const usage = {model: "test-model", requests: 1, responses: [{id: "r1", model: "test-model", usage: {input_tokens: 1000, output_tokens: 100, total_tokens: 1100, input_tokens_details: {cached_tokens: 300}}}]};
          emit({threadId: args.threadId, kind: "usage", text: JSON.stringify(usage)});
          messages[args.threadId].push({...common, usage, items, id: `${common.turnId}-answer`, role: "assistant", content: answer, status: cancelled ? "cancelled" : "completed", error: cancelled ? "Cancelled" : null});
          return;
        },
    };
    w.__TAURI_INTERNALS__ = {
      transformCallback: (fn: (event: unknown) => void) => {const id = ++next; callbacks.set(id, fn); return id;},
      unregisterCallback: (id: number) => callbacks.delete(id),
      invoke: async (cmd: string, args: any) => {
        w.ipcCalls.push({cmd, args: clone(args)});
        if (cmd === "plugin:event|listen") {listeners.set(args.handler, args.handler); return args.handler;}
        if (cmd === "plugin:event|unlisten") {listeners.delete(args.eventId); return;}
        if (Object.hasOwn(handlers, cmd)) return (handlers[cmd as keyof NativeCommands] as (args: any) => unknown)(args);
        throw new Error(`Unexpected IPC: ${cmd}`);
      },
    };
    w.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener: (_: string, id: number) => callbacks.delete(id)};
  }, {start: initialFen, empty, initialLanguage});
}
