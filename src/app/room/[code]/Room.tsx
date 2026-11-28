"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  getSocket,
  askQuestion,
  answerQuestion,
  finalGuess,
  sendChat,
  playAgain,
  useHint,
  onSnapshot,
  type Snapshot,
} from "@/lib/socket";
import type { LogMsg, Answer } from "@/types";

type View = "nickname" | "game";

interface RoomProps {
  initialCode: string;
}

export default function Room({ initialCode }: RoomProps) {
  const router = useRouter();
  const code = initialCode;

  const [view, setView] = useState<View>("nickname");
  const [nickname, setNickname] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [selectedCards, setSelectedCards] = useState<Set<string>>(new Set());
  const [finalGuessMode, setFinalGuessMode] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [myHint, setMyHint] = useState<string | null>(null);
  const nicknameInputRef = useRef<HTMLInputElement>(null);

  // Derived
  const myIndex = snapshot?.myIndex ?? 0;
  const me = snapshot?.players[myIndex];
  const opponent = snapshot?.players[1 - myIndex];
  const isMyTurn = snapshot?.turn === myIndex;
  const isPlaying = snapshot?.status === "playing";
  const isFinished = snapshot?.status === "finished";
  const myRemaining = me ? 24 - (snapshot?.myEliminated?.length ?? 0) : 24;
  const oppRemaining = opponent?.remaining ?? 24;
  const mySecret = snapshot?.mySecret ?? "";
  const myEliminated = new Set(snapshot?.myEliminated ?? []);
  const pending = snapshot?.pending;

  // Room join / re-join
  useEffect(() => {
    const savedNick = localStorage.getItem("guess-who-nickname");
    if (savedNick) {
      setNickname(savedNick);
      setView("game");
    }
  }, []);

  // Socket subscription
  useEffect(() => {
    if (view !== "game" || !code) return;

    const s = getSocket();
    s.emit("room:join", { code, nickname }, (res: Snapshot | { error: string }) => {
      if ("error" in res) {
        // Room not found or full → redirect to lobby
        router.push("/");
      } else {
        setSnapshot(res);
      }
    });

    const unsub = onSnapshot((snap) => setSnapshot(snap));
    return () => unsub();
  }, [code, nickname, view, router]);

  // Join handler
  const handleJoin = () => {
    const trimmed = nickname.trim().slice(0, 24) || "Player";
    setNickname(trimmed);
    localStorage.setItem("guess-who-nickname", trimmed);
    setView("game");
  };

  // Selection helpers
  const toggleCard = (name: string) => {
    setSelectedCards((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const isSelected = (name: string) => selectedCards.has(name);
  const isEliminated = (name: string) => myEliminated.has(name);

  // Ask selected cards
  const handleAsk = async () => {
    if (selectedCards.size === 0 || !isPlaying || !isMyTurn) return;
    await askQuestion([...selectedCards]);
    setSelectedCards(new Set());
  };

  // Answer pending question
  const handleAnswer = async (ans: Answer) => {
    if (!pending || pending.by === myIndex || !isMyTurn) return;
    await answerQuestion(ans);
  };

  // Final guess
  const handleFinalGuess = async (cardName: string) => {
    if (!isPlaying || !finalGuessMode) return;
    await finalGuess(cardName);
    setFinalGuessMode(false);
  };

  // Chat
  const [chatText, setChatText] = useState("");
  const handleChat = () => {
    const t = chatText.trim();
    if (!t) return;
    sendChat(t);
    setChatText("");
  };

  // Hint system
  const generateQuestionChips = useCallback((): string[] => {
    if (!snapshot || !opponent) return [];
    const deck = snapshot.deck;
    const oppCandidates = deck
      .filter((c) => !myEliminated.has(c.name))
      .map((c) => c);

    // Count tag frequencies among opponent's remaining cards
    const tagCounts = new Map<string, number>();
    for (const c of oppCandidates) {
      for (const tag of c.tags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    // Pick tags that split the candidate set best (closest to half)
    const total = oppCandidates.length;
    const sorted = [...tagCounts.entries()]
      .filter(([, count]) => count > 0 && count < total)
      .sort((a, b) => Math.abs(a[1] - total / 2) - Math.abs(b[1] - total / 2))
      .slice(0, 4)
      .map(([tag]) => tag);
    return sorted;
  }, [snapshot, myEliminated]);

  const handleUseHint = async () => {
    if (!snapshot || hintsUsed >= 2) return;
    const res = await useHint();
    if (!res.ok) {
      setMyHint(res.error ? `Hint: ${res.error}` : "Hint unavailable.");
      return;
    }
    setMyHint(`Hint: the opponent's character has the trait "${res.clue}".`);
    setHintsUsed((h) => h + 1);
    // Fairness: the server already logs "X used a hint (N left)" to the
    // shared feed, which both players see in the chat panel.
  };

  // Play again / switch category
  const handlePlayAgain = (categoryId?: string) => {
    playAgain(categoryId);
    setFinalGuessMode(false);
    setSelectedCards(new Set());
    setMyHint(null);
    setHintsUsed(0);
  };

  // Render helpers
  const questionChips = generateQuestionChips();

  if (view === "nickname") {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 bg-slate-950">
        <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-700 p-8 shadow-2xl animate-in zoom-in-95">
          <h2 className="text-2xl font-bold text-white mb-2">Enter Room {code}</h2>
          <p className="text-slate-400 mb-6">Choose a nickname to join the game.</p>
          <input
            ref={nicknameInputRef}
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={24}
            onKeyDown={(e) => e.key === "Enter" && handleJoin()}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition mb-4"
            placeholder="Your nickname"
            autoFocus
          />
          <button
            onClick={handleJoin}
            disabled={!nickname.trim()}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            Join Game
          </button>
        </div>
      </main>
    );
  }

  if (!snapshot) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent" />
      </main>
    );
  }

  // ---- GAME VIEW ----
  const deck = snapshot.deck;

  // Top bar
  const inviteUrl = `${window.location.origin}/room/${code}`;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-3 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          {/* Room code + copy */}
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm text-slate-400">Room:</span>
            <code className="text-lg font-mono font-bold text-indigo-300 tracking-widest bg-slate-800 px-3 py-1 rounded">{code}</code>
            <button
              onClick={() => navigator.clipboard.writeText(inviteUrl)}
              className="text-sm rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-700 hover:text-white transition flex items-center gap-1.5"
              title="Copy invite link"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" /></svg>
              Copy Link
            </button>
          </div>

          {/* Your secret card */}
          {mySecret && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm text-slate-400">Your secret:</span>
              <div className="relative w-20 h-28 flex-shrink-0">
                <div className="card-flip">
                  <div className="card-flip-inner">
                    <div className="card-face">
                      <img
                        src={deck.find((c) => c.name === mySecret)?.image ?? ""}
                        alt={mySecret}
                        className="w-full h-full object-cover rounded-lg border-2 border-indigo-500"
                      />
                    </div>
                    <div className="card-face card-face--back bg-slate-800 rounded-lg border-2 border-slate-600 flex items-center justify-center">
                      <span className="text-xs font-mono text-slate-400">🔒</span>
                    </div>
                  </div>
                </div>
              </div>
              <span className="text-sm font-medium text-indigo-300 truncate max-w-xs">{mySecret}</span>
            </div>
          )}

          {/* Opponent remaining badge */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-400">Opponent:</span>
            <span className="rounded-full bg-emerald-900/30 border border-emerald-600/50 px-3 py-1 text-emerald-300 font-mono text-sm">
              {oppRemaining}/24
            </span>
          </div>
        </div>
      </header>

      {/* Main Grid + Side Panel */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Character Grid */}
        <section className="flex-1 p-4 md:p-6 overflow-y-auto">
          <div className="max-w-5xl mx-auto">
            {/* Remaining counter */}
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-200">Your Board</h3>
              <span className="text-sm text-slate-400 font-mono">
                Remaining: {myRemaining}/24
              </span>
            </div>

            {/* 6x4 Grid */}
            <div
              className={`grid grid-cols-4 sm:grid-cols-6 gap-2 ${finalGuessMode ? "gold-guess" : ""}`}
              role="list"
              aria-label="Character cards"
            >
              {deck.map((char) => {
                const eliminated = isEliminated(char.name);
                const selected = isSelected(char.name);
                const isSecret = char.name === mySecret;
                return (
                  <button
                    key={char.name}
                    onClick={() => {
                      if (isFinished) return;
                      if (finalGuessMode) {
                        handleFinalGuess(char.name);
                      } else {
                        toggleCard(char.name);
                      }
                    }}
                    disabled={eliminated || isFinished}
                    className={`relative group card-flip w-full aspect-[3/4] min-w-0 ${
                      eliminated ? "card-eliminated" : ""
                    } ${selected && !finalGuessMode ? "ring-2 ring-indigo-400" : ""} ${
                      finalGuessMode ? "cursor-crosshair" : "cursor-pointer"
                    }`}
                    aria-pressed={selected}
                    aria-label={
                      finalGuessMode
                        ? `Guess: ${char.name}`
                        : `${char.name}${eliminated ? " (eliminated)" : selected ? " (selected)" : ""}`
                    }
                  >
                    <div className={`card-flip-inner w-full h-full ${eliminated ? "is-flipped" : ""}`}>
                      <div className="card-face relative">
                        <img
                          src={char.image}
                          alt={char.name}
                          className="w-full h-full object-cover rounded-lg border-2 border-slate-700"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent rounded-lg opacity-0 group-hover:opacity-100 transition-opacity" />
                        <div className="absolute bottom-2 left-2 right-2 text-white text-xs font-medium truncate drop-shadow-lg">
                          {char.name}
                        </div>
                        {eliminated && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" /></svg>
                          </div>
                        )}
                        {finalGuessMode && !eliminated && (
                          <div className="absolute inset-0 flex items-center justify-center bg-yellow-400/20 rounded-lg border-2 border-yellow-400">
                            <span className="text-yellow-300 font-bold text-lg drop-shadow">GUESS?</span>
                          </div>
                        )}
                      </div>
                      <div className="card-face card-face--back bg-slate-800 rounded-lg border-2 border-slate-600 flex items-center justify-center">
                        <span className="text-2xl font-mono text-slate-400">❓</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Final Guess Toggle */}
            <div className="mt-4 flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={finalGuessMode}
                  onChange={(e) => setFinalGuessMode(e.target.checked)}
                  disabled={isFinished}
                  className="w-4 h-4 rounded border-slate-600 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-sm text-slate-300">Make Final Guess</span>
              </label>
              {finalGuessMode && (
                <span className="text-xs text-yellow-400 animate-pulse">Click a card to guess</span>
              )}
            </div>

            {/* Hint chips */}
            {questionChips.length > 0 && !isFinished && (
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Suggested questions">
                <span className="text-xs text-slate-500 self-center mr-2">Suggested:</span>
                {questionChips.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => {
                      const cardsWithTag = deck
                        .filter((c) => c.tags.includes(tag) && !myEliminated.has(c.name))
                        .map((c) => c.name);
                      setSelectedCards(new Set(cardsWithTag));
                    }}
                    disabled={isFinished}
                    className="text-xs rounded-full bg-slate-800 border border-slate-700 px-3 py-1 text-slate-300 hover:bg-slate-700 hover:text-white hover:border-indigo-500 transition"
                  >
                    Has "{tag}"?
                  </button>
                ))}
              </div>
            )}

            {/* Hint button */}
            {!isFinished && hintsUsed < 2 && (
              <div className="mt-4">
                <button
                  onClick={handleUseHint}
                  className="w-full rounded-lg bg-amber-600/20 border border-amber-600/50 px-4 py-2 text-amber-300 hover:bg-amber-600/30 transition flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  Use Hint ({2 - hintsUsed} left)
                </button>
              </div>
            )}

            {/* My hint display */}
            {myHint && (
              <div className="mt-3 p-3 rounded-lg bg-amber-900/30 border border-amber-600/50 text-amber-200 text-sm animate-in fade-in">
                {myHint}
              </div>
            )}
          </div>
        </section>

        {/* Side/Bottom Panel: Q&A + Chat */}
        <aside className="w-full md:w-80 bg-slate-900 border-l border-slate-800 flex flex-col overflow-hidden">
          {/* Turn Indicator */}
          <div className={`p-4 border-b border-slate-800 ${isMyTurn ? "bg-indigo-900/20" : ""}`}>
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isMyTurn ? "bg-indigo-400 animate-pulse" : "bg-slate-600"
                }`}
              />
              <span className="text-sm font-medium text-slate-200">
                {isMyTurn ? "Your turn" : "Opponent's turn"}
              </span>
            </div>
            {pending && pending.by !== myIndex && isMyTurn && (
              <p className="mt-2 text-sm text-slate-400">
                Question: <span className="text-slate-200 font-mono">{pending.cards.join(", ")}</span>
              </p>
            )}
          </div>

          {/* Quick Replies / Ask Selected */}
          <div className="p-4 border-b border-slate-800 flex-1 flex flex-col">
            {pending && pending.by !== myIndex && isMyTurn ? (
              // Answering phase
              <div className="flex-1 flex flex-col justify-center gap-2">
                <p className="text-sm text-slate-400 text-center">Answer the question:</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleAnswer("yes")}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-white font-medium hover:bg-emerald-500 active:bg-emerald-700 transition"
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => handleAnswer("maybe")}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-white font-medium hover:bg-amber-500 active:bg-amber-700 transition"
                  >
                    Maybe
                  </button>
                  <button
                    onClick={() => handleAnswer("no")}
                    className="rounded-lg bg-red-600 px-3 py-2 text-white font-medium hover:bg-red-500 active:bg-red-700 transition"
                  >
                    No
                  </button>
                </div>
              </div>
            ) : isMyTurn && isPlaying ? (
              // Asking phase
              <div className="flex-1 flex flex-col justify-center gap-2">
                <p className="text-sm text-slate-400 text-center">
                  {selectedCards.size > 0
                    ? `${selectedCards.size} card${selectedCards.size > 1 ? "s" : ""} selected`
                    : "Select cards to ask"}
                </p>
                <button
                  onClick={handleAsk}
                  disabled={selectedCards.size === 0}
                  className="rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  Ask Selected Cards
                </button>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-sm text-slate-500 text-center">
                  {isFinished ? "Game Over" : "Waiting for opponent…"}
                </p>
              </div>
            )}
          </div>

          {/* Chat */}
          <div className="p-4 border-b border-slate-800 flex-1 flex flex-col min-h-0">
            <h4 className="text-sm font-semibold text-slate-300 mb-2">Chat</h4>
            <div className="flex-1 overflow-y-auto space-y-2 mb-3" role="log" aria-live="polite">
              {snapshot.log.slice(-50).map((msg) => (
                <div
                  key={msg.id}
                  className={`text-sm ${
                    msg.kind === "system"
                      ? "text-slate-500 italic"
                      : msg.kind === "answer"
                      ? "text-emerald-300"
                      : msg.kind === "flip"
                      ? "text-yellow-300"
                      : "text-slate-300"
                  }`}
                >
                  <span className="font-medium text-slate-400">{msg.from}:</span>{" "}
                  <span>{msg.text}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleChat()}
                placeholder="Type a message…"
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition text-sm"
              />
              <button
                onClick={handleChat}
                disabled={!chatText.trim()}
                className="rounded-lg bg-indigo-600 px-3 py-2 text-white hover:bg-indigo-500 disabled:opacity-50 transition text-sm"
              >
                Send
              </button>
            </div>
          </div>

          {/* Game Over Banner */}
          {isFinished && snapshot.revealed && snapshot.secrets.length === 2 && (
            <div className="p-4 border-t border-slate-800 bg-slate-900/50 backdrop-blur-sm animate-in slide-in-from-bottom-4">
              <div className="rounded-xl bg-gradient-to-r from-indigo-900/50 to-emerald-900/50 border border-indigo-500/30 p-4 mb-3">
                <h4 className="text-lg font-bold text-white mb-2">
                  {snapshot.winner === me?.nickname ? "🎉 You Win!" : "😔 You Lose"}
                </h4>
                <div className="grid grid-cols-2 gap-3 text-center text-sm">
                  <div>
                    <p className="text-slate-400">Your secret</p>
                    <p className="font-mono text-indigo-300">{snapshot.secrets[myIndex]}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Opponent's secret</p>
                    <p className="font-mono text-emerald-300">{snapshot.secrets[1 - myIndex]}</p>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handlePlayAgain()}
                  className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-500 transition"
                >
                  Play Again
                </button>
                <button
                  onClick={() => router.push("/")}
                  className="flex-1 rounded-lg bg-slate-700 border border-slate-600 px-4 py-2 font-semibold text-slate-200 hover:bg-slate-600 transition"
                >
                  Switch Category
                </button>
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}