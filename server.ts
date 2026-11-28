/* eslint-disable no-console */
// Custom Next.js + Socket.io server for Guess Who?.
//
// Run:
//   npm run dev   →  tsx server.ts
//   npm run start  →  cross-env NODE_ENV=production tsx server.ts

import { createServer, type Server as HttpServer } from "http";
import next from "next";
import { Server as SocketIOServer, type Socket } from "socket.io";
import {
  CATEGORIES,
  getCategory,
  customCategory,
  type Category,
} from "./src/lib/categories";
import {
  makeRoomCode,
  pickSecrets,
  applyAnswer,
  botChooseQuestion,
  botFinalGuess,
  botShouldGuess,
  botAnswer,
  TOTAL_CARDS,
} from "./src/lib/game";
import type {
  Answer,
  Char,
  CustomDeckInput,
  LogMsg,
  Snapshot,
} from "./src/types";

// ---------------------------------------------------------------------------
// Domain types
// ---------------------------------------------------------------------------

interface Player {
  id: string;
  nickname: string;
  socketId?: string;
  isBot: boolean;
  eliminated: Set<string>;
  secret?: string;
  hintsUsed: number;
  // Bot bookkeeping
  botCandidates?: Set<string>;
  botYesSupport?: Map<string, number>;
}

interface Room {
  code: string;
  category: Category;
  players: Player[];
  status: Snapshot["status"];
  turn: number | null;
  winner: string | null;
  revealed: boolean;
  secrets: string[];
  pending: { by: number; cards: string[] } | null;
  log: LogMsg[];
  logSeq: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function systemMsg(text: string): LogMsg {
  return { id: -1, from: "system", text, kind: "system", ts: Date.now() };
}

function pushLog(r: Room, msg: Omit<LogMsg, "id" | "ts">) {
  r.log.push({ ...msg, id: ++r.logSeq, ts: Date.now() });
  if (r.log.length > 200) r.log.splice(0, r.log.length - 200);
}

function buildSnapshot(r: Room, viewerIndex?: number): Snapshot {
  const snap: Snapshot = {
    code: r.code,
    category: {
      id: r.category.id,
      label: r.category.label,
      emoji: r.category.emoji,
    },
    deck: r.category.chars,
    players: r.players.map((p, i) => ({
      nickname: p.nickname,
      isBot: p.isBot,
      remaining: TOTAL_CARDS - p.eliminated.size,
      connected: p.socketId !== undefined || p.isBot,
      isHost: i === 0,
    })),
    status: r.status,
    turn: r.turn,
    winner: r.winner,
    revealed: r.revealed,
    secrets: r.revealed ? r.secrets : [],
    pending: r.pending,
    log: r.log,
  };
  if (viewerIndex !== undefined && r.players[viewerIndex]) {
    const p = r.players[viewerIndex];
    snap.myIndex = viewerIndex;
    snap.mySecret = p.secret;
    snap.myEliminated = [...p.eliminated];
  }
  return snap;
}

function broadcast(io: SocketIOServer, r: Room) {
  // Public snapshot to all sockets in the room.
  const pub = buildSnapshot(r);
  io.to(r.code).emit("snapshot", pub);
  // Per-player private snapshot (secret + eliminated set).
  r.players.forEach((p, i) => {
    if (p.socketId && !p.isBot) {
      io.to(p.socketId).emit("snapshot", buildSnapshot(r, i));
    }
  });
}

// ---------------------------------------------------------------------------
// Bot
// ---------------------------------------------------------------------------

function botAct(io: SocketIOServer, r: Room, botIdx: number, delay = 800) {
  setTimeout(() => {
    if (r.status !== "playing" || r.turn !== botIdx) return;
    const bot = r.players[botIdx];
    const human = r.players.find((p, i) => !p.isBot && i !== botIdx);
    if (!bot || !human || !bot.botCandidates || !bot.botYesSupport) return;

    // If there's a pending question directed at the bot, answer it.
    if (r.pending && r.pending.by === botIdx) {
      // Bot answering: apply to bot's own eliminated set.
      const ans = botAnswer(bot.secret!, r.pending.cards);
      bot.eliminated = applyAnswer(bot.eliminated, r.pending.cards, ans);
      // The human's question is answered → return turn to the human.
      r.pending = null;
      r.turn = humanIndex(r);
      const label = ans === "yes" ? "Yes" : ans === "no" ? "No" : "Maybe";
      pushLog(r, {
        from: bot.nickname,
        text: `${label}`,
        kind: "answer",
        answer: ans,
      });
      broadcast(io, r);
      return;
    }

    // Bot's turn: decide whether to guess or ask.
    if (botShouldGuess(bot.botCandidates, bot.botYesSupport) || bot.botCandidates.size <= 1) {
      const guess = botFinalGuess(r.category.chars, bot.botCandidates, bot.botYesSupport);
      const correct = guess === human.secret;
      r.status = "finished";
      r.revealed = true;
      r.secrets = r.players.map((p) => p.secret!);
      r.winner = correct ? bot.nickname : human.nickname;
      r.turn = null;
      r.pending = null;
      pushLog(r, {
        from: bot.nickname,
        text: `I guess it's ${guess}!`,
        kind: "flip",
      });
      pushLog(
        r,
        systemMsg(
          correct
            ? `${bot.nickname} guessed correctly and wins!`
            : `${bot.nickname} guessed wrong! ${human.nickname} wins!`
        )
      );
      broadcast(io, r);
      return;
    }

    const question = botChooseQuestion(r.category.chars, bot.botCandidates);
    r.pending = { by: botIdx, cards: question };
    pushLog(r, {
      from: bot.nickname,
      text: `Is your secret one of: ${question.join(", ")}`,
      kind: "flip",
    });
    // Now it's the human's turn to answer.
    r.turn = humanIndex(r);
    broadcast(io, r);
  }, delay);
}

function humanIndex(r: Room): number {
  return r.players.findIndex((p) => !p.isBot);
}

// ---------------------------------------------------------------------------
// Room lifecycle
// ---------------------------------------------------------------------------

const rooms = new Map<string, Room>();
const liveCodes = new Set<string>();

function createRoom(
  io: SocketIOServer,
  host: { socketId: string; nickname: string },
  categoryId: string,
  customDeck?: CustomDeckInput,
  solo?: boolean
): Room {
  const code = makeRoomCode(liveCodes);
  let category: Category;

  if (categoryId === "custom" && customDeck && customDeck.entries.length >= 2) {
    const chars: Char[] = customDeck.entries
      .map((line) => {
        const [name, img] = line.split("|").map((s) => s.trim());
        return { name: name || "???", image: img || undefined, tags: [] };
      })
      .filter((c) => c.name);
    category = customCategory({
      label: customDeck.label || "Custom Deck",
      chars: chars.map((c) => ({ name: c.name, image: c.image, tags: [] })),
    });
  } else {
    category = getCategory(categoryId) ?? CATEGORIES[0];
  }

  const room: Room = {
    code,
    category,
    players: [
      {
        id: code + "-0",
        nickname: host.nickname,
        socketId: host.socketId,
        isBot: false,
        eliminated: new Set(),
        hintsUsed: 0,
      },
    ],
    status: "waiting",
    turn: null,
    winner: null,
    revealed: false,
    secrets: [],
    pending: null,
    log: [systemMsg(`Room ${code} created.`)],
    logSeq: 0,
  };

  if (solo) {
    room.players.push({
      id: code + "-bot",
      nickname: "Smart Bot",
      isBot: true,
      eliminated: new Set(),
      hintsUsed: 0,
    });
    pushLog(room, systemMsg("Smart Bot joined."));
  }

  rooms.set(code, room);
  return room;
}

function startRoom(io: SocketIOServer, r: Room) {
  const [s0, s1] = pickSecrets(r.category.chars);
  r.players[0].secret = s0;
  r.players.forEach((p, i) => {
    if (p.isBot) {
      p.secret = s1;
      p.botCandidates = new Set(r.category.chars.map((c) => c.name));
      p.botYesSupport = new Map();
    }
  });
  r.status = "playing";
  r.turn = 0;
  r.winner = null;
  r.revealed = false;
  r.secrets = [];
  r.pending = null;
  pushLog(r, systemMsg("Game started — you move first."));
  broadcast(io, r);
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

const port = parseInt(process.env.PORT || "3000", 10);
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer: HttpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    cors: { origin: "*" },
  });

  io.on("connection", (socket: Socket) => {
    let myRoom: Room | null = null;

    // ---- create room (host) ----
    socket.on(
      "room:create",
      (
        payload: {
          nickname: string;
          categoryId: string;
          customDeck?: CustomDeckInput;
          solo?: boolean;
        },
        cb?: (snap: Snapshot | { error: string }) => void
      ) => {
        const nickname = (payload?.nickname ?? "").trim().slice(0, 24) || "Player";
        const r = createRoom(
          io,
          { socketId: socket.id, nickname },
          payload?.categoryId ?? "anime",
          payload?.customDeck,
          payload?.solo
        );
        socket.join(r.code);
        myRoom = r;

        if (payload?.solo) {
          startRoom(io, r);
          botAct(io, r, 1, 1500);
        }

        const snap = buildSnapshot(r, 0);
        socket.emit("snapshot", snap);
        cb?.(snap);
      }
    );

    // ---- join room (challenger) ----
    socket.on(
      "room:join",
      (
        payload: { code: string; nickname: string },
        cb?: (snap: Snapshot | { error: string }) => void
      ) => {
        const code = (payload?.code ?? "").trim().toUpperCase();
        const nickname = (payload?.nickname ?? "").trim().slice(0, 24) || "Player";
        const r = rooms.get(code);

        if (!r) {
          cb?.({ error: "Room not found." });
          return;
        }
        const humanCount = r.players.filter((p) => !p.isBot).length;
        if (humanCount >= 1 && r.status === "waiting") {
          // Solo room: swap the bot out for the real challenger.
          const botIdx = r.players.findIndex((p) => p.isBot);
          if (botIdx !== -1) {
            r.players[botIdx].nickname = nickname;
            r.players[botIdx].isBot = false;
            r.players[botIdx].socketId = socket.id;
            r.players[botIdx].botCandidates = undefined;
            r.players[botIdx].botYesSupport = undefined;
            r.players[botIdx].eliminated = new Set();
            pushLog(r, systemMsg(`${nickname} joined — replacing the bot.`));
            startRoom(io, r);
          }
        } else if (humanCount >= 2) {
          cb?.({ error: "This room already has two players." });
          return;
        }

        socket.join(r.code);
        myRoom = r;
        const idx = getOrCreatePlayerIndex(r, socket.id);
        const snap = buildSnapshot(r, idx);
        socket.emit("snapshot", snap);
        cb?.(snap);
      }
    );

    function getOrCreatePlayerIndex(r: Room, socketId: string): number {
      return r.players.findIndex((p) => p.socketId === socketId);
    }

    // ---- ask a question ----
    socket.on(
      "question",
      (payload: { cards: string[] }, cb?: (ok: boolean) => void) => {
        const r = myRoom;
        if (!r) return cb?.(false);
        const me = getOrCreatePlayerIndex(r, socket.id);
        if (me === -1 || r.status !== "playing" || r.turn !== me)
          return cb?.(false);

        const validNames = new Set(r.category.chars.map((c) => c.name));
        const cards = [
          ...new Set(Array.isArray(payload?.cards) ? payload.cards : []),
        ].filter((n) => validNames.has(n));
        if (cards.length === 0 || cards.length > TOTAL_CARDS)
          return cb?.(false);

        r.pending = { by: me, cards };
        const targetIdx = me === 0 ? 1 : 0;
        pushLog(r, {
          from: r.players[me].nickname,
          text: `Is your secret one of: ${cards.join(", ")}`,
          kind: "flip",
        });
        r.turn = targetIdx;

        // If the target is a bot, let it act.
        if (r.players[targetIdx]?.isBot) {
          botAct(io, r, targetIdx, 800);
        }
        broadcast(io, r);
        cb?.(true);
      }
    );

    // ---- answer a pending question ----
    socket.on(
      "answer",
      (payload: { answer: Answer }, cb?: (ok: boolean) => void) => {
        const r = myRoom;
        if (!r || !r.pending) return cb?.(false);
        const me = getOrCreatePlayerIndex(r, socket.id);
        if (me === -1 || r.turn !== me) return cb?.(false);

        const valid: Answer[] = ["yes", "no", "maybe"];
        if (!valid.includes(payload?.answer)) return cb?.(false);

        const ans = payload.answer;
        const tested = r.pending.cards;

        // Apply elimination to the answerer's own board.
        r.players[me].eliminated = applyAnswer(r.players[me].eliminated, tested, ans);

        // If the asker is a bot, update its candidate tracking.
        const asker = r.players[r.pending.by];
        if (asker?.isBot && asker.botCandidates) {
          if (ans === "no") {
            for (const n of tested) asker.botCandidates.delete(n);
          } else {
            const kept = new Set(tested);
            for (const n of [...asker.botCandidates])
              if (!kept.has(n)) asker.botCandidates.delete(n);
            for (const n of tested)
              asker.botYesSupport!.set(n, (asker.botYesSupport!.get(n) ?? 0) + 1);
          }
        }

        const label = ans === "yes" ? "Yes" : ans === "no" ? "No" : "Maybe";
        pushLog(r, {
          from: r.players[me].nickname,
          text: `${label} — ${tested.join(", ")}`,
          kind: "answer",
          answer: ans,
        });

        r.pending = null;
        // Return turn to the asker.
        r.turn = r.players.findIndex((p) => p === asker);

        // If the asker is a bot, let it act.
        if (r.turn !== -1 && r.players[r.turn]?.isBot) {
          botAct(io, r, r.turn, 800);
        }
        broadcast(io, r);
        cb?.(true);
      }
    );

    // ---- final guess ----
    socket.on(
      "finalGuess",
      (payload: { card: string }, cb?: (ok: boolean) => void) => {
        const r = myRoom;
        if (!r || r.status !== "playing") return cb?.(false);
        const me = getOrCreatePlayerIndex(r, socket.id);
        if (me === -1) return cb?.(false);

        const validNames = new Set(r.category.chars.map((c) => c.name));
        if (!validNames.has(payload?.card ?? "")) return cb?.(false);

        const guess = payload.card;
        const oppIdx = me === 0 ? 1 : 0;
        const opp = r.players[oppIdx];
        if (!opp) return cb?.(false);

        const correct = guess === opp.secret;
        r.status = "finished";
        r.revealed = true;
        r.secrets = r.players.map((p) => p.secret!);
        r.winner = correct ? r.players[me].nickname : opp.nickname;
        r.turn = null;
        r.pending = null;

        pushLog(r, {
          from: r.players[me].nickname,
          text: `I guess it's ${guess}!`,
          kind: "flip",
        });
        pushLog(
          r,
          systemMsg(
            correct
              ? `${r.players[me].nickname} guessed correctly and wins!`
              : `${r.players[me].nickname} guessed wrong — ${opp.nickname} wins!`
          )
        );
        broadcast(io, r);
        cb?.(true);
      }
    );

    // ---- hint ----
    socket.on(
      "hint",
      (cb?: (res: { ok: boolean; clue?: string; error?: string }) => void) => {
      const r = myRoom;
      if (!r) return cb?.({ ok: false, error: "Not in a room." });
      const me = getOrCreatePlayerIndex(r, socket.id);
      if (me === -1) return cb?.({ ok: false, error: "Not in a room." });

      const player = r.players[me];
      if (r.status !== "playing")
        return cb?.({ ok: false, error: "The game hasn't started." });
      if ((player.hintsUsed ?? 0) >= 2)
        return cb?.({ ok: false, error: "No hints left this game." });

      // The hint is about the OPPOSITE player's secret.
      const oppIdx = me === 0 ? 1 : 0;
      const opp = r.players[oppIdx];
      if (!opp || !opp.secret)
        return cb?.({ ok: false, error: "No opponent yet." });

      const oppChar = r.category.chars.find((c) => c.name === opp.secret);
      if (!oppChar || oppChar.tags.length === 0)
        return cb?.({ ok: false, error: "No clues for this card." });

      const clue = oppChar.tags[Math.floor(Math.random() * oppChar.tags.length)];
      player.hintsUsed = (player.hintsUsed ?? 0) + 1;

      pushLog(
        r,
        systemMsg(
          `${player.nickname} used a hint (${2 - (player.hintsUsed ?? 0)} left).`
        )
      );

      cb?.({ ok: true, clue });
      // Don't broadcast the clue to everyone — it's private to the user.
      // The log line keeps fairness, the clue stays local.
    }
    );

    // ---- chat ----
    socket.on("chat", (payload: { text: string }) => {
      const r = myRoom;
      if (!r) return;
      const me = getOrCreatePlayerIndex(r, socket.id);
      if (me === -1) return;
      const text = (payload?.text ?? "").trim().slice(0, 300);
      if (!text) return;
      pushLog(r, { from: r.players[me].nickname, text, kind: "chat" });
      broadcast(io, r);
    });

    // ---- play again ----
    socket.on(
      "playAgain",
      (payload?: { categoryId?: string }, cb?: () => void) => {
        const r = myRoom;
        if (!r) return cb?.();
        const categoryId = payload?.categoryId ?? r.category.id;
        const cat =
          categoryId === "custom"
            ? r.category
            : getCategory(categoryId) ?? r.category;
        r.category = cat;
        for (const p of r.players) {
          p.eliminated = new Set();
          p.secret = undefined;
          p.hintsUsed = 0;
          p.botCandidates = p.isBot
            ? new Set(cat.chars.map((c) => c.name))
            : undefined;
          p.botYesSupport = p.isBot ? new Map() : undefined;
        }
        pushLog(r, systemMsg(`Category: ${cat.label}. New game starting…`));
        startRoom(io, r);
        cb?.();
      }
    );

    // ---- disconnect / leave ----
    socket.on("disconnect", () => {
      if (!myRoom) return;
      const r = myRoom;
      const pIdx = getOrCreatePlayerIndex(r, socket.id);
      if (pIdx !== -1) {
        r.players[pIdx].socketId = undefined;
        pushLog(r, {
          from: r.players[pIdx].nickname,
          text: `${r.players[pIdx].nickname} disconnected.`,
          kind: "system",
        });
        // If the human leaves during play, bot wins by default.
        if (r.status === "playing") {
          const bot = r.players.find((p) => p.isBot);
          if (bot) {
            r.status = "finished";
            r.revealed = true;
            r.secrets = r.players.map((p) => p.secret!);
            r.winner = bot.nickname;
            r.turn = null;
            r.pending = null;
            pushLog(r, systemMsg(`${bot.nickname} wins — player disconnected.`));
          }
        }
        broadcast(io, r);
      }
      // Schedule room cleanup if no live humans remain.
      setTimeout(() => {
        if (!r.players.some((p) => p.socketId && !p.isBot)) {
          rooms.delete(r.code);
          liveCodes.delete(r.code);
        }
      }, 60_000);
      myRoom = null;
    });
  });

  httpServer.listen(port, () => {
    console.log(`\n  🎯 Guess Who? server → http://localhost:${port}\n`);
  });
});
