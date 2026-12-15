import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Recognition } from "./board/recognition";

export const isNative = isTauri();
export type PlayerSide = "white" | "black";
export interface Thread {
  title?: string;
  id: string;
  fen: string;
  initialFen: string;
  playerSide: PlayerSide;
  tags: string[];
  tagsUpdatedAt: number;
  updatedAt: number;
}
export interface WireItem {
  type: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  output?: string;
  [key: string]: unknown;
}
export interface Message {
  id: string;
  turnId: string;
  role: "user" | "assistant";
  content: string;
  fen: string;
  status: string;
  error: string | null;
  items: WireItem[];
  createdAt: number;
  usage: TurnUsage | null;
}
export interface TurnUsage {
  model: string;
  requests: number;
  responses: {
    id: string;
    model: string;
    usage: {
      input_tokens: number;
      output_tokens: number;
      total_tokens: number;
      input_tokens_details?: { cached_tokens?: number };
      output_tokens_details?: { reasoning_tokens?: number };
    };
  }[];
}
export interface ThreadDetail {
  thread: Thread;
  messages: Message[];
  positions: PositionSnapshot[];
}
export interface PositionSnapshot {
  id: string;
  fen: string;
  afterMessageCount: number;
  createdAt: number;
}
export interface SavedVariation {
  id: string;
  fen: string;
  moves: string[];
  createdAt: number;
}
export interface Auth {
  connected: boolean;
  sharing: boolean;
  email: string | null;
}
export interface Settings {
  enginePath: string;
  model: string;
  outputLanguage: "en" | "es" | "ca" | "de" | "fr" | "it" | "pt";
  theme: "green" | "blue";
  showBestMove: boolean;
}
export interface Bootstrap {
  platform: string;
  nativeSplash?: boolean;
  analysisAvailable: boolean;
  threads: Thread[];
  settings: Settings;
  auth: Auth | null;
  authError: string | null;
  dataDir: string;
}
export interface Model {
  id: string;
  name: string;
}
export interface AnalysisLine {
  rank: number;
  depth: number;
  scoreType: string;
  score: number;
  bound: string | null;
  pv: string[];
  san: string[];
}
export interface Analysis {
  engine: string;
  fen: string;
  scorePerspective: "white";
  bestMove: string;
  lines: AnalysisLine[];
  timeMs: number;
}
export interface AgentEvent {
  threadId: string;
  kind: string;
  text: string;
}

export interface NativeCommands {
  bootstrap: { args: undefined; result: Bootstrap };
  set_appearance: { args: { dark: boolean }; result: void };
  finish_launch: { args: undefined; result: void };
  create_thread: { args: { fen: string; tags: string[]; playerSide: PlayerSide; title?: string }; result: Thread };
  get_thread: { args: { id: string }; result: ThreadDetail };
  update_thread: { args: { id: string; tags?: string[]; title?: string }; result: void };
  delete_thread: { args: { id: string }; result: void };
  list_variations: { args: { threadId: string }; result: SavedVariation[] };
  save_variation: { args: { threadId: string; fen: string; moves: string[] }; result: SavedVariation };
  delete_variation: { args: { threadId: string; id: string }; result: void };
  save_settings: { args: Settings; result: void };
  connect_chatgpt: { args: undefined; result: Auth };
  cancel_sign_in: { args: undefined; result: void };
  disconnect_chatgpt: { args: undefined; result: void };
  list_models: { args: undefined; result: Model[] };
  pick_library_photo: { args: undefined; result: string | null };
  recognize_position: { args: { image: string }; result: Recognition };
  analyze_position: {
    args: { requestId: string; request: { fen: string; moves: string[]; searchMoves: string[]; timeMs: number; multiPv: number } };
    result: Analysis;
  };
  cancel_analysis: { args: { requestId: string }; result: void };
  send_message: { args: { threadId: string; text: string; fen: string }; result: void };
  stop_turn: { args: { threadId: string }; result: void };
}

export function call<K extends keyof NativeCommands>(
  command: K,
  ...[args]: NativeCommands[K]["args"] extends undefined ? [] : [NativeCommands[K]["args"]]
): Promise<NativeCommands[K]["result"]> {
  if (!isNative)
    return Promise.reject(
      new Error("Native services are disconnected. Open the Linares app."),
    );
  return invoke<NativeCommands[K]["result"]>(command, args ? { ...args } : undefined);
}
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
export async function external(url: string) {
  if (!/^https?:\/\//.test(url)) return;
  if (isNative) await openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
