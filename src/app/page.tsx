"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CATEGORIES,
  type Category,
  type CustomDeckInput,
} from "@/lib/categories";
import {
  createRoom,
  joinRoom,
  type CreateResult,
  type JoinResult,
} from "@/lib/socket";
import type { Snapshot } from "@/types";

export default function Lobby() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [category, setCategory] = useState<Category>(CATEGORIES[0]);
  const [joinCode, setJoinCode] = useState("");
  const [joinNickname, setJoinNickname] = useState("");
  const [customDeck, setCustomDeck] = useState<CustomDeckInput>({
    label: "My Custom Deck",
    entries: [],
  });
  const [showCustom, setShowCustom] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const nicknameRef = useRef<HTMLInputElement>(null);

  // Persist nickname & custom deck in localStorage
  useEffect(() => {
    const saved = localStorage.getItem("guess-who-nickname");
    if (saved) {
      setNickname(saved);
      setJoinNickname(saved);
    }
    const savedDeck = localStorage.getItem("guess-who-custom-deck");
    if (savedDeck) {
      try {
        setCustomDeck(JSON.parse(savedDeck));
      } catch {
        /* ignore */
      }
    }
  }, []);

  const handleCreate = async (solo = false) => {
    if (!nickname.trim()) return nicknameRef.current?.focus();
    setError("");
    setCreating(true);
    localStorage.setItem("guess-who-nickname", nickname.trim());
    try {
      const res: CreateResult = await createRoom({
        nickname: nickname.trim(),
        categoryId: category.id,
        customDeck: category.id === "custom" ? customDeck : undefined,
        solo,
      });
      if (res.ok) {
        router.push(`/room/${res.code}`);
      } else {
        setError(res.error);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim() || !joinNickname.trim())
      return (setError("Enter a room code and your nickname."), undefined);
    setError("");
    setJoining(true);
    localStorage.setItem("guess-who-nickname", joinNickname.trim());
    try {
      const res: JoinResult = await joinRoom(
        joinCode.trim().toUpperCase(),
        joinNickname.trim()
      );
      if (res.ok) {
        router.push(`/room/${joinCode.trim().toUpperCase()}`);
      } else {
        setError(res.error);
      }
    } finally {
      setJoining(false);
    }
  };

  const handleCustomSave = () => {
    localStorage.setItem("guess-who-custom-deck", JSON.stringify(customDeck));
    setShowCustom(false);
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-slate-950">
      {/* Header */}
      <header className="mb-10 text-center">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
          <span className="text-white">Guess Who?</span>
          <span className="text-indigo-400 ml-2">Online</span>
        </h1>
        <p className="mt-2 text-slate-400 text-lg">
          24-card grid • Real-time multiplayer • Smart AI solo
        </p>
      </header>

      {/* Error toast */}
      {error && (
        <div
          className="mb-6 w-full max-w-md rounded-lg bg-red-900/30 border border-red-600/50 p-4 text-red-200 text-sm animate-in fade-in slide-in-from-top-2"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* Create Room */}
      <section className="w-full max-w-md space-y-4 mb-8">
        <h2 className="text-xl font-semibold text-slate-200">
          Create a Room
        </h2>

        {/* Nickname */}
        <div>
          <label
            htmlFor="nickname"
            className="block text-sm font-medium text-slate-300 mb-1"
          >
            Your Nickname
          </label>
          <input
            ref={nicknameRef}
            id="nickname"
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={24}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
            placeholder="Player"
            autoFocus
          />
        </div>

        {/* Category picker */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Category
          </label>
          <select
            value={category.id}
            onChange={(e) => {
              const cat = CATEGORIES.find((c) => c.id === e.target.value);
              if (cat) setCategory(cat);
            }}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition appearance-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            onClick={() => handleCreate(false)}
            disabled={creating}
            className="col-span-2 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {creating ? "Creating…" : "Create Multiplayer Room"}
          </button>
          <button
            onClick={() => handleCreate(true)}
            disabled={creating}
            className="rounded-lg bg-slate-700 border border-slate-600 px-4 py-3 font-semibold text-slate-200 hover:bg-slate-600 active:bg-slate-500 disabled:opacity-50 transition"
          >
            {creating ? "Starting…" : "Solo vs Smart Bot"}
          </button>
        </div>
      </section>

      {/* OR divider */}
      <div className="w-full max-w-md flex items-center gap-4 my-6 text-slate-500">
        <span className="flex-1 border-t border-slate-700" />
        <span className="text-sm font-medium">OR</span>
        <span className="flex-1 border-t border-slate-700" />
      </div>

      {/* Join Room */}
      <section className="w-full max-w-md space-y-4 mb-8">
        <h2 className="text-xl font-semibold text-slate-200">
          Join a Room
        </h2>
        <div>
          <label
            htmlFor="joinCode"
            className="block text-sm font-medium text-slate-300 mb-1"
          >
            Room Code (5 letters)
          </label>
          <input
            id="joinCode"
            type="text"
            value={joinCode}
            onChange={(e) =>
              setJoinCode(e.target.value.toUpperCase().slice(0, 5))
            }
            maxLength={5}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition uppercase tracking-widest"
            placeholder="ABCDE"
          />
        </div>
        <div>
          <label
            htmlFor="joinNickname"
            className="block text-sm font-medium text-slate-300 mb-1"
          >
            Your Nickname
          </label>
          <input
            id="joinNickname"
            type="text"
            value={joinNickname}
            onChange={(e) => setJoinNickname(e.target.value)}
            maxLength={24}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
            placeholder="Player"
          />
        </div>
        <button
          onClick={handleJoin}
          disabled={joining}
          className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {joining ? "Joining…" : "Join Room"}
        </button>
      </section>

      {/* Custom Deck modal */}
      <section className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => setShowCustom(true)}
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-slate-300 hover:bg-slate-700 transition flex items-center justify-center gap-2"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
            />
          </svg>
          + Custom Deck
        </button>

        {showCustom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-700 p-6 shadow-2xl animate-in zoom-in-95">
              <h3 className="text-lg font-semibold mb-4">
                Custom Deck — {customDeck.entries.length}/24 cards
              </h3>
              <div className="space-y-2 mb-4">
                <input
                  type="text"
                  value={customDeck.label}
                  onChange={(e) =>
                    setCustomDeck({ ...customDeck, label: e.target.value })
                  }
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
                  placeholder="Deck label"
                  maxLength={32}
                />
                <textarea
                  value={customDeck.entries.join("\n")}
                  onChange={(e) => {
                    const lines = e.target.value
                      .split("\n")
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .slice(0, 24);
                    setCustomDeck({ ...customDeck, entries: lines });
                  }}
                  rows={10}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition font-mono text-sm resize-none"
                  placeholder="One card per line: Name | image URL (optional)
Example:
Pikachu | https://example.com/pikachu.png
Charizard"
                />
                <p className="text-xs text-slate-500">
                  Up to 24 cards. Format: <code className="text-slate-400">
                    Name | imageUrl
                  </code>
                </p>
              </div>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowCustom(false)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-slate-200 hover:bg-slate-600 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCustomSave}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-500 transition"
                >
                  Save & Use
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Footer hint */}
      <footer className="mt-12 text-center text-xs text-slate-600">
        <p>
          Share the 5-letter room code or the full URL with friends.
        </p>
      </footer>
    </main>
  );
}