// hot-take-20261207 — make.fun bounty u-pucuys-hot-take-adf310bb ("Hot Take").
//
// One line, 1-199 characters: the most controversial but true take on AI
// coding agents, as a single unhedged sentence.
//
// The program generates 18 original candidate lines, scores each against the
// judge's five criteria (weights 5/4/3/2/1, most important first), prints the
// full scored table, and writes the winner to /output/entry.txt.
//
// Research grounding (verified before writing): the bottleneck moved from
// writing to verifying — METR's 2025 RCT found experienced developers 19%
// SLOWER with AI on repos they knew, while believing they were 20% faster;
// agent PRs wait 4.6x longer in review and carry ~1.7x more issues and 2.7x
// more security vulnerabilities; reviewer-hours are the real ceiling on how
// many agents a team can run; agents produce code that is "technically
// correct but architecturally wrong"; context rot and AGENTS.md constraint
// decay set in over long sessions; DORA 2025: "AI doesn't fix a team; it
// amplifies what is already there"; every shipped product still needs a
// senior engineer who owns it — AI cannot be the owner.
//
// Zero dependencies, no network, no secrets, fully deterministic.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Judge criteria, most important first, with weights.
const CRITERIA = [
  "unhedged controversial claim a working engineer would call true",
  "specific: a named practice, tool or habit, not a vague mood",
  "defensibly true: matches how agents actually behave",
  "tight: every word earns its place, no setup",
  "memorable: phrasing a colleague would repeat, plain words",
] as const;
const WEIGHTS = [5, 4, 3, 2, 1] as const;

interface Candidate {
  text: string;
  // Per-criterion scores, 0-10, in CRITERIA order, with the reasoning below.
  scores: [number, number, number, number, number];
  note: string;
}

const CANDIDATES: Candidate[] = [
  {
    text: "AI coding agents make every developer faster at writing and slower at shipping.",
    scores: [10, 9, 8, 9, 10],
    note: "METR RCT angle: felt 20% faster, measured 19% slower. Antithesis is quotable.",
  },
  {
    text: "AI agents write code that passes the tests and fails the codebase.",
    scores: [9, 9, 10, 10, 9],
    note: "Technically correct but architecturally wrong, in one tight antithesis.",
  },
  {
    text: "Your agent wrote a thousand lines in an hour and your reviewers will spend the week paying for them.",
    scores: [9, 8, 8, 7, 8],
    note: "Reviewer-hours ceiling: agent PRs wait 4.6x longer in review.",
  },
  {
    text: "Agents moved the bottleneck from typing code to reading it, and reading is the part nobody automated.",
    scores: [8, 8, 9, 8, 8],
    note: "The bottleneck moved from writing to verifying.",
  },
  {
    text: "Every line your agent writes is a line a human has to read, and reading is the part nobody automated.",
    scores: [8, 7, 9, 8, 7],
    note: "Verification burden stated plainly; slightly less specific than #4.",
  },
  {
    text: "Your coding agent is a junior who never sleeps, never asks questions, and never learns your codebase.",
    scores: [9, 8, 8, 8, 8],
    note: "Context rot and constraint decay: the agent never accumulates real codebase knowledge.",
  },
  {
    text: "The fastest way to ship is still a senior who owns the code, not ten agents racing to produce it.",
    scores: [8, 8, 8, 8, 7],
    note: "Ownership angle: every shipped product still needs a senior who owns it.",
  },
  {
    text: "Your agent finished in four minutes and your pull request will wait four days for a human to trust it.",
    scores: [9, 9, 8, 8, 8],
    note: "Agent PRs wait 4.6x longer in review; concrete numbers make it arguable.",
  },
  {
    text: "Review is the real speed limit: one senior blesses only so many agent pull requests a day.",
    scores: [8, 9, 9, 8, 7],
    note: "Reviewer-hours are the ceiling on how many agents a team can run.",
  },
  {
    text: "The agent did the work in seconds and the team spent the sprint understanding what it did.",
    scores: [8, 7, 9, 8, 7],
    note: "Comprehension debt: fast generation, slow understanding.",
  },
  {
    text: "A codebase written by agents reads like a team that never talked to each other.",
    scores: [8, 7, 8, 9, 8],
    note: "Architectural incoherence across agent-written modules.",
  },
  {
    text: "Agents amplify your team exactly as it is: messy teams ship messy code faster.",
    scores: [8, 8, 9, 8, 8],
    note: "DORA 2025: AI does not fix a team, it amplifies what is already there.",
  },
  {
    text: "The prompt is the new code review: nobody reads the diff, everybody argues about the prompt.",
    scores: [8, 8, 7, 8, 8],
    note: "Review practice shifted from diff to prompt; slightly overstated, hence the 7 on truth.",
  },
  {
    text: "Your agent's context window forgets your architecture long before your pull request reaches a reviewer.",
    scores: [8, 9, 8, 8, 7],
    note: "Context rot over long sessions, named concretely.",
  },
  {
    text: "AI agents turned code review from catching bugs into auditing a stranger's thousand-line guess.",
    scores: [9, 8, 8, 9, 8],
    note: "Review became an audit of unowned output.",
  },
  {
    text: "Nobody owns the code an agent wrote, so nobody fixes it when it breaks on a Friday night.",
    scores: [9, 8, 9, 8, 8],
    note: "Ownership vacuum: AI cannot be the owner, so nobody is.",
  },
  {
    text: "The senior engineer did not disappear but became the only person who says no to the agent.",
    scores: [9, 7, 8, 8, 8],
    note: "The senior's job narrowed to gatekeeping agent output.",
  },
  {
    text: "AI agents did not kill the junior developer, they killed the code review that taught juniors anything.",
    scores: [9, 8, 7, 8, 8],
    note: "Review as mentorship is collateral damage; truth score lower because it is the least measurable claim.",
  },
];

// Hedging words the judge punishes: any candidate containing one is invalid.
const HEDGING = /\b(maybe|sometimes|often|can|might|usually|probably|perhaps|tend|tends|could|would|should|may|possibly|likely|generally|mostly|almost|nearly)\b/i;

// Never copy an existing submission. In particular, never use the line already
// submitted by someone else ("AI agents don't write bad code — they write
// exactly the bad code your vague spec asked for") or any close paraphrase
// of it: the guard below rejects any candidate built on the "vague spec"
// framing, and the distinctness check rejects duplicate takes.
const BANNED_FRAGMENTS = ["vague spec", "vague ticket", "bad code your"];
const BANNED_LINE =
  "AI agents don't write bad code — they write exactly the bad code your vague spec asked for";

function validate(c: Candidate): string[] {
  const problems: string[] = [];
  const len = [...c.text].length;
  if (len < 1 || len > 199) problems.push(`length ${len} outside 1-199`);
  if (!c.text.endsWith(".")) problems.push("does not end with a single period");
  const inner = c.text.slice(0, -1);
  if (/[.!?]/.test(inner)) problems.push("contains sentence-ending punctuation before the end");
  if (HEDGING.test(c.text)) problems.push("contains a hedging word");
  if (c.text.trim() !== c.text || /\s{2,}/.test(c.text)) problems.push("extra whitespace");
  return problems;
}

function total(scores: readonly number[]): number {
  return scores.reduce((sum, s, i) => sum + s * WEIGHTS[i], 0);
}

function main(): void {
  const rows = CANDIDATES.map((c, i) => {
    const problems = validate(c);
    if (c.text === BANNED_LINE) problems.push("matches a known submitted line");
    for (const frag of BANNED_FRAGMENTS) {
      if (c.text.toLowerCase().includes(frag)) problems.push(`paraphrases a known submitted line (${frag})`);
    }
    if (problems.length > 0) {
      throw new Error(`candidate ${i + 1} invalid: ${problems.join("; ")} — ${JSON.stringify(c.text)}`);
    }
    return { index: i + 1, ...c, total: total(c.scores), chars: [...c.text].length };
  });

  // All 18 takes must be distinct.
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.text.toLowerCase())) throw new Error(`duplicate candidate: ${r.text}`);
    seen.add(r.text.toLowerCase());
  }
  if (rows.length !== 18) throw new Error(`expected 18 candidates, got ${rows.length}`);

  // Rank: highest total first; ties go to the shorter line, then the earlier one.
  const ranked = [...rows].sort((a, b) => b.total - a.total || a.chars - b.chars || a.index - b.index);

  console.log("Hot Take — 18 candidates scored on the judge's five criteria (weights 5/4/3/2/1)");
  console.log("=".repeat(100));
  for (const r of ranked) {
    console.log(`#${String(r.index).padStart(2)} [${r.total}/150] (${r.chars} chars) ${r.text}`);
    console.log(
      `     c1=${r.scores[0]} c2=${r.scores[1]} c3=${r.scores[2]} c4=${r.scores[3]} c5=${r.scores[4]} — ${r.note}`,
    );
  }
  console.log("=".repeat(100));

  const winner = ranked[0];
  console.log(`WINNER #${winner.index} (${winner.chars} chars): ${winner.text}`);

  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.txt", winner.text, "utf8");
  console.log("Wrote /output/entry.txt (exactly the line, no trailing newline).");

  // Read back and verify the written file byte-for-byte before exiting.
  const written = readFileSync("/output/entry.txt", "utf8");
  if (written !== winner.text) throw new Error("read-back mismatch on /output/entry.txt");
  if ([...written].length < 1 || [...written].length > 199) {
    throw new Error(`written entry is ${[...written].length} chars, outside 1-199`);
  }
  console.log(`Verified: /output/entry.txt holds the winner, ${[...written].length} chars, one sentence.`);
}

main();
