// Shared types for the Guess Who multiplayer game.

export interface Char {
  name: string;
  tags: string[];
  image?: string;
}

export interface Category {
  id: string;
  label: string;
  emoji: string;
  chars: Char[];
}

export interface CustomDeck {
  label: string;
  chars: { name: string; image?: string; tags?: string[] }[];
}

export type Answer = "yes" | "no" | "maybe";

export type Status = "waiting" | "playing" | "finished";

export interface LogMsg {
  id: number;
  from: string;
  text: string;
  kind: "chat" | "answer" | "system" | "flip";
  answer?: Answer;
  ts: number;
}

export interface PlayerPublic {
  nickname: string;
  isBot: boolean;
  remaining: number;
  connected: boolean;
  isHost: boolean;
}

export interface Snapshot {
  code: string;
  category: { id: string; label: string; emoji: string };
  deck: Char[];
  players: PlayerPublic[];
  status: Status;
  turn: number | null;
  winner: string | null;
  revealed: boolean;
  secrets: string[];
  pending?: { by: number; cards: string[] } | null;
  log: LogMsg[];
  myIndex?: number;
  mySecret?: string;
  myEliminated?: string[];
}

export interface CustomDeckInput {
  label: string;
  entries: string[]; // lines: "Name|imageUrl" or "Name"
}
