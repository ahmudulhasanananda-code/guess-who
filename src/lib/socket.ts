import { io, type Socket } from "socket.io-client";
import type {
  Answer,
  CustomDeckInput,
  Snapshot,
} from "@/types";

// Re-export shared types for convenience.
export type { Snapshot, CustomDeckInput, Answer } from "@/types";

// Lazily create / reuse a single socket per page load.
let socket: Socket | null = null;

function socketUrl(): string {
  // Connect to the same host that is serving this page. The dev and prod
  // servers both run Next + Socket.io on one port, so the default origin
  // (path /socket.io) works for both.
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "https" : "http";
  return `${proto}://${window.location.host}`;
}

export function getSocket(): Socket {
  if (!socket) {
    socket = io(socketUrl(), {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
  }
  return socket;
}

export type CreateResult =
  | { ok: true; code: string; snapshot: Snapshot }
  | { ok: false; error: string };
export type JoinResult =
  | { ok: true; snapshot: Snapshot }
  | { ok: false; error: string };

export function createRoom(
  payload: {
    nickname: string;
    categoryId: string;
    customDeck?: CustomDeckInput;
    solo?: boolean;
  }
): Promise<CreateResult> {
  const s = getSocket();
  return new Promise((resolve) => {
    const timeout = setTimeout(
      () => resolve({ ok: false, error: "Timed out connecting to server." }),
      15_000
    );
    s.emit(
      "room:create",
      payload,
      (res: Snapshot | { error: string }) => {
        clearTimeout(timeout);
        if ("error" in res) resolve({ ok: false, error: res.error });
        else
          resolve({
            ok: true,
            code: res.code,
            snapshot: res,
          });
      }
    );
  });
}

export function joinRoom(code: string, nickname: string): Promise<JoinResult> {
  const s = getSocket();
  return new Promise((resolve) => {
    const timeout = setTimeout(
      () => resolve({ ok: false, error: "Timed out connecting to server." }),
      15_000
    );
    s.emit(
      "room:join",
      { code, nickname },
      (res: Snapshot | { error: string }) => {
        clearTimeout(timeout);
        if ("error" in res) resolve({ ok: false, error: res.error });
        else resolve({ ok: true, snapshot: res });
      }
    );
  });
}

export function askQuestion(cards: string[]): Promise<boolean> {
  const s = getSocket();
  return new Promise((resolve) => {
    s.emit("question", { cards }, (ok?: boolean) => resolve(!!ok));
  });
}

export function answerQuestion(answer: Answer): Promise<boolean> {
  const s = getSocket();
  return new Promise((resolve) => {
    s.emit("answer", { answer }, (ok?: boolean) => resolve(!!ok));
  });
}

export function finalGuess(card: string): Promise<boolean> {
  const s = getSocket();
  return new Promise((resolve) => {
    s.emit("finalGuess", { card }, (ok?: boolean) => resolve(!!ok));
  });
}

export function sendChat(text: string) {
  getSocket().emit("chat", { text });
}

export function useHint(): Promise<{ ok: boolean; clue?: string; error?: string }> {
  const s = getSocket();
  return new Promise((resolve) => {
    s.emit("hint", (res: { ok: boolean; clue?: string; error?: string }) =>
      resolve(res ?? { ok: false, error: "No response." })
    );
  });
}

export function playAgain(categoryId?: string) {
  getSocket().emit("playAgain", categoryId ? { categoryId } : undefined);
}

export function onSnapshot(cb: (snap: Snapshot) => void): () => void {
  const s = getSocket();
  s.on("snapshot", cb);
  return () => {
    s.off("snapshot", cb);
  };
}
