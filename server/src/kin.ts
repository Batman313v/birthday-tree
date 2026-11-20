import type { PersonRow } from "./people.js";

/**
 * Kinship math.
 *
 * The family graph has parent-child edges (each person has 0..2 parents) and
 * spouse edges. Blood relations (parent, sibling, cousin, …) are derived from
 * parent-child edges only and always take priority. When two people are only
 * connected through marriage, the shortest path over parent/child/spouse edges
 * is interpreted as a sequence of steps (U = up to a parent, D = down to a
 * child, S = across to a spouse) and mapped to an in-law / step label.
 */

type AncestorMap = Map<number, number>; // ancestor id -> generations up

/**
 * Map of every ancestor reachable from `startId` to the minimum number of
 * generations between them. Cycles in bad data are guarded against.
 */
export function ancestorsOf(startId: number, parentsOf: Map<number, number[]>): AncestorMap {
  const result: AncestorMap = new Map([[startId, 0]]);
  const queue: Array<[number, number]> = [[startId, 0]];
  while (queue.length > 0) {
    const [id, gen] = queue.shift()!;
    const parents = parentsOf.get(id) ?? [];
    for (const p of parents) {
      const next = gen + 1;
      if (next > 20) continue; // sanity bound
      const existing = result.get(p);
      if (existing === undefined || next < existing) {
        result.set(p, next);
        queue.push([p, next]);
      }
    }
  }
  return result;
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

function ordinal(n: number): string {
  if (n <= ORDINALS.length) return ORDINALS[n - 1];
  return `${n}th`;
}

function removedLabel(n: number): string {
  if (n === 1) return "once removed";
  if (n === 2) return "twice removed";
  if (n === 3) return "thrice removed";
  return `${n} times removed`;
}

function greatPrefix(n: number): string {
  // n >= 3 generations: 3 -> "great-", 4 -> "great-great-", ...
  const count = n - 2;
  return Array.from({ length: count }, () => "great-").join("");
}

/**
 * Blood-relation label of `other` to `self`, from parent-child edges only.
 * Returns null when there is no blood relation.
 */
function bloodRelationLabel(
  selfId: number,
  otherId: number,
  parentsOf: Map<number, number[]>,
): string | null {
  const selfAnc = ancestorsOf(selfId, parentsOf);
  const otherAnc = ancestorsOf(otherId, parentsOf);

  // other is an ancestor of self
  const upOther = selfAnc.get(otherId);
  if (upOther !== undefined) {
    if (upOther === 1) return "Parent";
    if (upOther === 2) return "Grandparent";
    return `${greatPrefix(upOther)}Grandparent`;
  }

  // self is an ancestor of other
  const upSelf = otherAnc.get(selfId);
  if (upSelf !== undefined) {
    if (upSelf === 1) return "Child";
    if (upSelf === 2) return "Grandchild";
    return `${greatPrefix(upSelf)}Grandchild`;
  }

  // siblings share a parent (distance 1 from both — a nephew shares a
  // grandparent at distance 2, so this must not match)
  const selfParents = parentsOf.get(selfId) ?? [];
  if (selfParents.some((p) => otherAnc.get(p) === 1)) return "Sibling";

  // cousin / aunt / uncle / nephew / niece: find the common ancestor
  // minimizing total distance
  let best: { a: number; b: number } | null = null;
  for (const [anc, distA] of selfAnc) {
    if (anc === selfId) continue;
    const distB = otherAnc.get(anc);
    if (distB === undefined || distB === 0) continue;
    if (!best || distA + distB < best.a + best.b) best = { a: distA, b: distB };
  }
  if (!best) return null;

  const { a, b } = best;
  // One side at distance 1: the other person is a sibling of an ancestor
  // (aunt/uncle when other is the sibling, nephew/niece when self is).
  if (a === 1 && b >= 2) {
    const base = b === 2 ? "Nephew or niece" : `${greatPrefix(b)}Nephew or niece`;
    return base;
  }
  if (b === 1 && a >= 2) {
    const base = a === 2 ? "Aunt or uncle" : `${greatPrefix(a)}Aunt or uncle`;
    return base;
  }
  // Each generation up past the shared parent raises the degree by one:
  // 2 up each = first cousins, 3 up each = second cousins, ...
  const degree = Math.max(1, Math.min(a, b) - 1);
  const removed = Math.abs(a - b);
  const base = degree === 1 ? "Cousin" : `${ordinal(degree)} cousin`;
  return removed === 0 ? base : `${base}, ${removedLabel(removed)}`;
}

/**
 * First name of a person, for gender inference.
 */
function firstName(name: string): string {
  const m = name.trim().split(/\s+/)[0];
  return m ? m.toLowerCase() : "";
}

const MALE_NAMES = new Set([
  "adam", "alan", "allan", "andrew", "bruce", "brian", "chris", "christopher",
  "colin", "daniel", "david", "derek", "dennis", "ed", "edward", "frank",
  "garry", "gary", "george", "gordon", "harold", "ian", "james", "jason",
  "jeff", "jeffrey", "joe", "john", "jonathan", "keith", "kenny", "kevin",
  "kyle", "larry", "lewis", "mark", "michael", "mike", "nathan", "nigel",
  "oliver", "paul", "peter", "phil", "philip", "ralph", "ray", "reg", "reggie",
  "richard", "robert", "ryan", "sam", "samuel", "scott", "sean", "shawn",
  "steve", "steven", "terry", "thomas", "tim", "timothy", "tony", "trevor",
  "victor", "wade", "walt", "walter", "warren", "wayne", "will", "william",
  "willy", "xavier", "yuri", "zach", "zack",
]);

const FEMALE_NAMES = new Set([
  "alice", "ann", "anna", "anne", "claire", "clara", "diana", "donna",
  "elaine", "eleanor", "elle", "ellie", "emily", "frances", "gail", "gina",
  "grace", "gwen", "hannah", "heather", "helen", "jane", "jennifer", "jenny",
  "joan", "judy", "judith", "karen", "kate", "katie", "kathy", "katherine",
  "kendra", "kim", "kirsty", "kristin", "laura", "lauren", "linda", "lisa",
  "lucy", "mary", "maria", "margaret", "meg", "meghan", "melissa", "molly",
  "mona", "nancy", "nina", "olivia", "pam", "pamela", "pat", "patricia",
  "patty", "peggy", "rachel", "robin", "ruth", "sandra", "sandy", "sharon",
  "sheryl", "sue", "susan", "tina", "tracy", "valerie", "vicki", "wendy",
  "yolanda",
]);

/** Best-effort gender from a first name: "m", "f", or null. */
function genderOf(name: string): "m" | "f" | null {
  const f = firstName(name);
  if (!f) return null;
  if (MALE_NAMES.has(f)) return "m";
  if (FEMALE_NAMES.has(f)) return "f";
  return null;
}

/** Pick the gendered form; fall back to a neutral label when unknown. */
function pick(g: "m" | "f" | null, male: string, female: string, neutral: string): string {
  if (g === "m") return male;
  if (g === "f") return female;
  return neutral;
}

type Step = "U" | "D" | "S";

/**
 * Shortest step path from self to other over parent (U), child (D) and
 * spouse (S) edges. Returns null when unreachable. Among equal-length paths
 * the lexicographically smallest step sequence (U < D < S) is preferred, so
 * blood steps are taken before crossing a marriage.
 */
function shortestStepPath(
  selfId: number,
  otherId: number,
  parentsOf: Map<number, number[]>,
  childrenOf: Map<number, number[]>,
  spousesOf: Map<number, number[]>,
): string | null {
  const best = new Map<number, string>([[selfId, ""]]);
  const queue: number[] = [selfId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const path = best.get(id)!;
    if (id === otherId) return path;
    if (path.length >= 12) continue; // sanity bound
    const neighbors: Array<[number, Step]> = [
      ...(parentsOf.get(id) ?? []).map((n): [number, Step] => [n, "U"]),
      ...(childrenOf.get(id) ?? []).map((n): [number, Step] => [n, "D"]),
      ...(spousesOf.get(id) ?? []).map((n): [number, Step] => [n, "S"]),
    ];
    for (const [n, s] of neighbors) {
      const cand = path + s;
      const existing = best.get(n);
      if (existing === undefined || cand.length < existing.length || (cand.length === existing.length && cand < existing)) {
        best.set(n, cand);
        queue.push(n);
      }
    }
  }
  return null;
}

/**
 * Map a step sequence (read from self outward: U = up to a parent,
 * D = down to a child, S = across to a spouse) to a human label.
 * `otherName` is used to pick gendered forms.
 */
function labelFromSteps(steps: string, otherName: string): string {
  const g = genderOf(otherName);
  switch (steps) {
    case "S":
      return "Spouse";
    case "SU":
      return pick(g, "Father-in-law", "Mother-in-law", "Parent-in-law");
    case "SUD":
      return pick(g, "Brother-in-law", "Sister-in-law", "Sibling-in-law");
    case "DS":
      return pick(g, "Son-in-law", "Daughter-in-law", "Child-in-law");
    case "US":
      return pick(g, "Stepfather", "Stepmother", "Step-parent");
    case "SD":
      return pick(g, "Stepson", "Stepdaughter", "Step-child");
    case "USD":
      return pick(g, "Stepbrother", "Stepsister", "Stepsibling");
    case "UUS":
      return pick(g, "Step-grandfather", "Step-grandmother", "Step-grandparent");
    default: {
      // Descriptive fallback, e.g. "spouse's parent's child".
      const words: string[] = [];
      for (const s of steps) {
        if (s === "U") words.push("parent");
        else if (s === "D") words.push("child");
        else words.push("spouse");
      }
      return words.join("'s ");
    }
  }
}

/**
 * Human label for the relationship of `other` to `self`.
 * Returns null when no relation can be established.
 *
 * Blood relations (from parent-child edges) always take priority. When the
 * two people are only connected through marriage, the shortest path over
 * parent/child/spouse edges is interpreted as a step sequence and mapped to
 * an in-law / step label.
 */
export function relationLabel(
  selfId: number,
  otherId: number,
  parentsOf: Map<number, number[]>,
  childrenOf: Map<number, number[]>,
  spousesOf: Map<number, number[]>,
  otherName: string,
): string | null {
  if (selfId === otherId) return "You";
  if ((spousesOf.get(selfId) ?? []).includes(otherId)) return "Spouse";

  const blood = bloodRelationLabel(selfId, otherId, parentsOf);
  if (blood) return blood;

  const steps = shortestStepPath(selfId, otherId, parentsOf, childrenOf, spousesOf);
  if (!steps) return null;
  return labelFromSteps(steps, otherName);
}

/**
 * Generation of every person relative to the root (grandma).
 * Shortest path from root; people with no parent chain land in generation 1.
 *
 * When `spousePairs` is given, a fixpoint pass pulls each spouse pair onto
 * the same row: both partners end up in the lower (closer to the root) of
 * their two generations, so a spouse sits beside their partner in the tree.
 */
export function computeGenerations(
  people: Array<{ id: number; isRoot: number | boolean }>,
  parentsOf: Map<number, number[]>,
  childrenOf: Map<number, number[]>,
  spousePairs?: Array<{ a: number; b: number }>,
): Map<number, number> {
  const gens = new Map<number, number>();
  // People whose generation comes from the bloodline (root -> child edges),
  // or from a spouse whose does. They keep that generation; spouses without
  // a bloodline are pulled onto their partner's row, never the other way.
  const anchored = new Set<number>();
  const roots = people.filter((p) => p.isRoot);
  for (const r of roots) {
    gens.set(r.id, 0);
    anchored.add(r.id);
  }

  // BFS relaxation over parent edges (all edges weight 1).
  const queue: number[] = roots.map((r) => r.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    const gen = gens.get(id)!;
    for (const c of childrenOf.get(id) ?? []) {
      const candidate = gen + 1;
      const existing = gens.get(c);
      if (existing === undefined || candidate < existing) {
        gens.set(c, candidate);
        anchored.add(c);
        queue.push(c);
      }
    }
  }

  // Propagate generations to people with no bloodline:
  //  - a spouse joins their partner's row;
  //  - a parent of anchored children sits one row above their earliest child.
  // A bloodline (anchored) person is never moved by these constraints.
  let changed = true;
  while (changed) {
    changed = false;
    if (spousePairs) {
      for (const { a, b } of spousePairs) {
        const aAnchored = anchored.has(a);
        const bAnchored = anchored.has(b);
        if (aAnchored && !bAnchored) {
          gens.set(b, gens.get(a)!);
          anchored.add(b);
          changed = true;
        } else if (bAnchored && !aAnchored) {
          gens.set(a, gens.get(b)!);
          anchored.add(a);
          changed = true;
        }
      }
    }
    for (const p of people) {
      if (anchored.has(p.id)) continue;
      let minChildGen = Infinity;
      for (const c of childrenOf.get(p.id) ?? []) {
        if (anchored.has(c) && gens.get(c)! < minChildGen) minChildGen = gens.get(c)!;
      }
      if (minChildGen !== Infinity) {
        gens.set(p.id, Math.max(1, minChildGen - 1));
        anchored.add(p.id);
        changed = true;
      }
    }
  }

  // People with no bloodline, spouse, or child connection to the root: generation 1.
  for (const p of people) {
    if (!gens.has(p.id)) gens.set(p.id, 1);
  }

  return gens;
}

/**
 * The direct line from a person up to the root: [person, parent, ..., root].
 * When a person has multiple parents, follow the one that leads back to the
 * configured root — e.g. the biological parent who is a child of the root,
 * rather than a married-in spouse with no recorded parents (a dead end).
 * Falls back to the closest parent when none of them can reach the root.
 *
 * `rootIds` must be the explicitly configured root(s), not "generation 0":
 * the root's spouse is relaxed onto generation 0 as well, but is not the root.
 */
export function lineageToRoot(
  startId: number,
  parentsOf: Map<number, number[]>,
  gens: Map<number, number>,
  rootIds: Set<number>,
): number[] {
  const isRoot = (id: number) => rootIds.has(id);

  // True when `id` is the root or reaches it by following parent edges up.
  const canReachRoot = (id: number): boolean => {
    if (isRoot(id)) return true;
    const seen = new Set<number>([id]);
    const stack = [...(parentsOf.get(id) ?? [])];
    while (stack.length > 0) {
      const p = stack.pop()!;
      if (seen.has(p)) continue;
      seen.add(p);
      if (isRoot(p)) return true;
      for (const g of parentsOf.get(p) ?? []) stack.push(g);
    }
    return false;
  };

  const line: number[] = [startId];
  let current = startId;
  const seen = new Set([startId]);
  for (let i = 0; i < 30; i++) {
    if (isRoot(current)) break;
    const parents = (parentsOf.get(current) ?? []).filter((p) => !seen.has(p));
    if (parents.length === 0) break;
    const reaching = parents.filter((p) => canReachRoot(p));
    const pool = reaching.length > 0 ? reaching : parents;
    const next = pool.sort((a, b) => (gens.get(a) ?? 99) - (gens.get(b) ?? 99))[0];
    line.push(next);
    seen.add(next);
    current = next;
  }
  return line;
}

export type { PersonRow };
