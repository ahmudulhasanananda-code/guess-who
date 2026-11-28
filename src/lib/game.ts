import type { Char } from "../types";

// ---------------------------------------------------------------------------
// Pure, dependency-free game helpers shared by the socket server and the
// bot AI. No React, no socket.io — safe to run anywhere.
// ---------------------------------------------------------------------------

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no confusing 0/O/1/I
const CODE_LEN = 5;

export function makeRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < CODE_LEN; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) {
      existing.add(code);
      return code;
    }
  }
  throw new Error("Could not allocate a room code");
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Pick two distinct secrets for two players from the deck.
export function pickSecrets(deck: Char[], exclude?: string): [string, string] {
  const pool = shuffle(deck.map((d) => d.name)).filter((n) => n !== exclude);
  return [pool[0], pool[1]];
}

export const TOTAL_CARDS = 24;

/**
 * A "no" answer eliminates the tested set from the shared board.
 * Returns the new eliminated set (names only, deduped).
 */
export function applyAnswer(
  eliminated: Set<string>,
  tested: string[],
  answer: "yes" | "no" | "maybe"
): Set<string> {
  const next = new Set(eliminated);
  if (answer === "no") {
    for (const name of tested) next.add(name);
  }
  return next;
}

/**
 * Bot question selection.
 *
 * The bot is hunting the human's secret. It tracks `botCandidates` — the set of
 * cards the human's secret could still be. Each turn the bot picks a trait tag
 * that splits the current candidate set roughly in half, and asks "is your
 * secret any of THESE cards?". This is a classic binary-search-ish strategy.
 */
export function botChooseQuestion(
  deck: Char[],
  botCandidates: Set<string>
): string[] {
  const remaining = deck.filter((d) => botCandidates.has(d.name)).map((d) => d.name);
  if (remaining.length <= 2) return remaining; // just probe each

  // Count how many of the remaining cards carry each tag.
  const tagCounts = new Map<string, string[]>();
  for (const d of deck) {
    if (!botCandidates.has(d.name)) continue;
    for (const tag of d.tags) {
      const arr = tagCounts.get(tag) ?? [];
      arr.push(d.name);
      tagCounts.set(tag, arr);
    }
  }

  // Pick the tag that splits the candidate set most evenly (closest to half).
  let best: string[] | null = null;
  let bestDelta = Infinity;
  const total = remaining.length;
  for (const [tag, names] of tagCounts) {
    const size = names.length;
    if (size === 0 || size === total) continue; // no information
    const delta = Math.abs(size - total / 2);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = names;
    }
  }

  // Fallback: probe a single card.
  if (!best || best.length === 0) {
    return [remaining[0]];
  }
  return best;
}

/**
 * The bot's final guess. It guesses the candidate card that has survived the
 * most "yes" answers (most supported), breaking ties by order. When only one
 * candidate remains that is the answer.
 */
export function botFinalGuess(
  deck: Char[],
  botCandidates: Set<string>,
  yesSupport: Map<string, number>
): string {
  const remaining = deck
    .filter((d) => botCandidates.has(d.name))
    .map((d) => d.name);
  if (remaining.length === 0) return deck[0].name;
  if (remaining.length === 1) return remaining[0];

  let best = remaining[0];
  let bestScore = -Infinity;
  for (const name of remaining) {
    const score = (yesSupport.get(name) ?? 0) - name.length * 0.0001;
    if (score > bestScore) {
      bestScore = score;
      best = name;
    }
  }
  return best;
}

/**
 * Should the bot commit a final guess this turn?
 * When its candidate set is down to a single card, or it has enough
 * accumulated yes-support to be confident.
 */
export function botShouldGuess(
  botCandidates: Set<string>,
  yesSupport: Map<string, number>
): boolean {
  if (botCandidates.size <= 2) return true;
  // If a single card leads support by a clear margin, commit.
  const scores = [...yesSupport.entries()].map(([n, s]) => [n, s] as const);
  if (scores.length === 0) return false;
  const top = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  const runner = scores.reduce(
    (acc, b) => (b[0] !== top[0] && b[1] > acc[1] ? b : acc),
    ["", -1] as [string, number]
  );
  return top[1] >= 3 && top[1] - runner[1] >= 2;
}

/**
 * Bot answer to a human's question "is my secret in S?".
 * The bot knows its secret exactly, so it answers truthfully — with a small
 * chance of a hedge ("maybe") to stay human-like and give the player a shot.
 */
export function botAnswer(
  secret: string,
  tested: string[]
): "yes" | "no" | "maybe" {
  const inSet = tested.includes(secret);
  if (!inSet) return "no";
  // It IS in the set. Usually "yes"; occasionally "maybe" to stay tricky.
  return Math.random() < 0.85 ? "yes" : "maybe";
}
