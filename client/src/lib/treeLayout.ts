import type { TreeData, TreePerson } from "../api/types";

export const NODE_W = 160;
export const NODE_H = 60;
const COUPLE_GAP = 14;
const VGAP = 88;
const PAD = 24;
/** Extra space between sibling branches so each family section gets some room. */
const BRANCH_GAP = 56;
/** Extra space before the trailing section of people with no recorded family. */
const ISOLATED_GAP = 120;

export interface LayoutNode extends TreePerson {
  x: number;
  y: number;
}

export interface Marriage {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Orthogonal genealogy connector (Gramps/FTM style): a drop from the family
 * (couple midpoint or single node), a horizontal sibling bus, and a drop down
 * to each child. Siblings hang from the same bus, grouped under their parents.
 */
export interface BusEdge {
  x0: number;
  y0: number;
  busY: number;
  xs: number[];
  y1: number;
}

/** Straight line for a child's non-primary parent (e.g. a second parent). */
export interface SecondaryEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Layout {
  nodes: LayoutNode[];
  buses: BusEdge[];
  secondary: SecondaryEdge[];
  marriages: Marriage[];
  width: number;
  height: number;
}

interface Unit {
  index: number;
  ids: number[];
  anchor: number;
  parentUnit: number | null;
  /** The parent person this unit hangs from (member of `parentUnit`). */
  primaryParent: number | null;
  children: number[];
  /**
   * Units with no parent of their own but whose members parent children that
   * hang under another unit (e.g. a married-in parent without a spouse row).
   * They sit to the right of that unit so their dashed lines stay short.
   */
  sideOf: number | null;
}

/**
 * Tidy-tree (Reingold–Tilford style) layout over "family units": a couple or a
 * single parent together with the children assigned to them.
 *
 * Each unit's children occupy disjoint horizontal slots, so sibling branches
 * never cross: the layout is a true tree drawing. A child belongs to the unit
 * of its primary parent (the couple unit when both parents are spouses,
 * otherwise the older parent); any additional parent is drawn as a dashed
 * secondary line. A parent with no recorded family of their own but children
 * hanging under another family is attached as a "side unit" to that family's
 * right, and the family bus starts at the midpoint of the whole block. Units
 * with no recorded family at all are placed in their own section at the end
 * of their row.
 */
export function layoutTree(data: TreeData): Layout {
  const empty: Layout = { nodes: [], buses: [], secondary: [], marriages: [], width: 0, height: 0 };
  if (data.people.length === 0) return empty;

  const byId = new Map<number, TreePerson>();
  for (const p of data.people) byId.set(p.id, p);

  const parentIds = new Map<number, number[]>();
  for (const e of data.edges) {
    if (!parentIds.has(e.child)) parentIds.set(e.child, []);
    parentIds.get(e.child)!.push(e.parent);
  }

  const spousePair = new Set<string>();
  for (const e of data.spouseEdges ?? []) {
    spousePair.add(`${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`);
  }
  const areSpouses = (a: number, b: number) => spousePair.has(`${Math.min(a, b)}:${Math.max(a, b)}`);

  // Couple pairing: spouses sharing a generation row sit side by side.
  const partnerOf = new Map<number, number>();
  for (const e of data.spouseEdges ?? []) {
    const ga = byId.get(e.a)?.generation;
    const gb = byId.get(e.b)?.generation;
    if (ga !== undefined && ga === gb) {
      partnerOf.set(e.a, e.b);
      partnerOf.set(e.b, e.a);
    }
  }

  // The member a unit hangs from: lowest generation (bloodline side), then the
  // member with recorded parents, then the smaller id — deterministic.
  const pickAnchor = (ids: number[]): number =>
    [...ids].sort((a, b) => {
      const ga = byId.get(a)!.generation;
      const gb = byId.get(b)!.generation;
      if (ga !== gb) return ga - gb;
      const pa = (parentIds.get(a)?.length ?? 0) > 0 ? 0 : 1;
      const pb = (parentIds.get(b)?.length ?? 0) > 0 ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return a - b;
    })[0];

  // Build units (couples first, since ids are visited in ascending order).
  const unitOf = new Map<number, number>();
  const units: Unit[] = [];
  const assigned = new Set<number>();
  for (const p of [...data.people].sort((a, b) => a.id - b.id)) {
    if (assigned.has(p.id)) continue;
    // A person with several spouses joins the first one (lowest id) as a
    // couple; the rest stay single units.
    const partner = partnerOf.get(p.id);
    const ids =
      partner !== undefined && !assigned.has(partner) && byId.has(partner) ? [p.id, partner] : [p.id];
    const index = units.length;
    units.push({
      index,
      ids,
      anchor: pickAnchor(ids),
      parentUnit: null,
      primaryParent: null,
      children: [],
      sideOf: null,
    });
    for (const id of ids) {
      unitOf.set(id, index);
      assigned.add(id);
    }
  }

  // Hang each unit under the unit of its anchor's primary parent.
  for (const u of units) {
    const parents = (parentIds.get(u.anchor) ?? []).filter(
      (pid) => (byId.get(pid)?.generation ?? 0) < byId.get(u.anchor)!.generation,
    );
    if (parents.length === 0) continue;
    let primary: number | null = null;
    // Two parents who are spouses form one family unit.
    outer: for (let i = 0; i < parents.length; i++) {
      for (let j = i + 1; j < parents.length; j++) {
        if (areSpouses(parents[i], parents[j])) {
          primary = parents[i];
          break outer;
        }
      }
    }
    if (primary === null) {
      primary = [...parents].sort(
        (a, b) => byId.get(a)!.generation - byId.get(b)!.generation || a - b,
      )[0];
    }
    u.primaryParent = primary;
    u.parentUnit = unitOf.get(primary) ?? null;
  }
  for (const u of units) {
    if (u.parentUnit !== null) units[u.parentUnit].children.push(u.index);
  }

  // A unit with no parents of its own but whose members parent children that
  // hang under another unit (a married-in parent without a spouse row) is
  // attached as a "side unit" to that family, so it sits right next to it and
  // the family bus can start at the midpoint between them. The family with
  // the most such children wins when several apply.
  const childIds = new Map<number, number[]>();
  for (const e of data.edges) {
    if (!childIds.has(e.parent)) childIds.set(e.parent, []);
    childIds.get(e.parent)!.push(e.child);
  }
  for (const u of units) {
    if (u.parentUnit !== null || u.children.length > 0) continue;
    const counts = new Map<number, number>();
    for (const m of u.ids) {
      for (const cid of childIds.get(m) ?? []) {
        const cu = unitOf.get(cid);
        // The family the child hangs under, not the child's own unit.
        const target = cu !== undefined ? units[cu].parentUnit ?? undefined : undefined;
        if (target === undefined || target === u.index) continue;
        counts.set(target, (counts.get(target) ?? 0) + 1);
      }
    }
    let best: number | null = null;
    let bestCount = 0;
    for (const [cu, n] of counts) {
      if (n > bestCount || (n === bestCount && best !== null && cu < best)) {
        best = cu;
        bestCount = n;
      }
    }
    if (best !== null) u.sideOf = best;
  }
  const sideUnitsOf = new Map<number, number[]>();
  for (const u of units) {
    if (u.sideOf !== null) {
      if (!sideUnitsOf.has(u.sideOf)) sideUnitsOf.set(u.sideOf, []);
      sideUnitsOf.get(u.sideOf)!.push(u.index);
    }
  }

  const ownW = (u: Unit) => (u.ids.length === 2 ? NODE_W * 2 + COUPLE_GAP : NODE_W);
  const span = new Array<number>(units.length).fill(0);
  const left = new Array<number>(units.length).fill(0);
  /** Left edge of the unit's node block (couple members or single node). */
  const nodeLeft = new Array<number>(units.length).fill(0);

  // Slot widths first (post-order): a unit's slot is its node block plus any
  // side units, or the sum of its children's slots plus branch gaps, whichever
  // is larger.
  const measure = (uIdx: number): number => {
    const u = units[uIdx];
    const sides = sideUnitsOf.get(uIdx) ?? [];
    const sideTotal = sides.reduce((acc, s) => acc + measure(s) + COUPLE_GAP, 0);
    const childTotal =
      u.children.reduce((acc, c) => acc + measure(c), 0) + BRANCH_GAP * Math.max(0, u.children.length - 1);
    span[uIdx] = Math.max(ownW(u) + sideTotal, childTotal);
    return span[uIdx];
  };

  // Then placement: the node block (unit + side units) is centered in the
  // slot, and children are packed left to right and centered under the unit.
  // Slots are disjoint by construction, which is what guarantees zero
  // crossings.
  const place = (uIdx: number, x0: number): void => {
    const u = units[uIdx];
    left[uIdx] = x0;
    const sides = sideUnitsOf.get(uIdx) ?? [];
    const blockW = ownW(u) + sides.reduce((acc, s) => acc + ownW(units[s]) + COUPLE_GAP, 0);
    let bx = x0 + (span[uIdx] - blockW) / 2;
    nodeLeft[uIdx] = bx;
    bx += ownW(u);
    for (const s of sides) {
      left[s] = bx;
      nodeLeft[s] = bx;
      bx += ownW(units[s]) + COUPLE_GAP;
    }
    if (u.children.length > 0) {
      const childTotal =
        u.children.reduce((acc, c) => acc + span[c], 0) + BRANCH_GAP * Math.max(0, u.children.length - 1);
      let cx = x0 + (span[uIdx] - childTotal) / 2;
      for (const c of u.children) {
        place(c, cx);
        cx += span[c] + BRANCH_GAP;
      }
    }
  };

  const roots = units
    .filter((u) => u.parentUnit === null && u.sideOf === null)
    .sort((a, b) => byId.get(a.anchor)!.generation - byId.get(b.anchor)!.generation || a.anchor - b.anchor);
  const treeRoots = roots.filter((u) => u.children.length > 0);
  const isolatedRoots = roots.filter((u) => u.children.length === 0);

  for (const u of roots) measure(u.index);
  let x = 0;
  for (const u of treeRoots) {
    place(u.index, x);
    x += span[u.index] + BRANCH_GAP;
  }
  if (treeRoots.length > 0 && isolatedRoots.length > 0) x += ISOLATED_GAP;
  for (const u of isolatedRoots) {
    place(u.index, x);
    x += span[u.index] + BRANCH_GAP;
  }

  // Place nodes: node block (couple members side by side) at its left edge.
  const pos = new Map<number, { x: number; y: number }>();
  for (const u of units) {
    const y = byId.get(u.anchor)!.generation * (NODE_H + VGAP);
    const x0 = nodeLeft[u.index];
    u.ids.forEach((id, i) => pos.set(id, { x: x0 + i * (NODE_W + COUPLE_GAP), y }));
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { x: nx, y: ny } of pos.values()) {
    minX = Math.min(minX, nx);
    maxX = Math.max(maxX, nx + NODE_W);
    maxY = Math.max(maxY, ny + NODE_H);
  }
  const ox = -minX + PAD;
  const oy = PAD;

  const nodes: LayoutNode[] = data.people.map((p) => {
    const { x: nx, y: ny } = pos.get(p.id)!;
    return { ...p, x: nx + ox, y: ny + oy };
  });

  // Family origin: the midpoint of the family block — the unit's node(s) plus
  // any attached side units, which sit to the right on the same row.
  const originOf = (u: Unit): { x: number; y: number } => {
    const a = pos.get(u.ids[0])!;
    let leftEdge = a.x;
    let rightEdge = a.x + NODE_W;
    if (u.ids.length === 2) {
      const b = pos.get(u.ids[1])!;
      leftEdge = Math.min(a.x, b.x);
      rightEdge = Math.max(a.x, b.x) + NODE_W;
    }
    for (const s of sideUnitsOf.get(u.index) ?? []) {
      const first = pos.get(units[s].ids[0])!;
      const last = pos.get(units[s].ids[units[s].ids.length - 1])!;
      rightEdge = Math.max(rightEdge, Math.max(first.x, last.x) + NODE_W);
    }
    return { x: (leftEdge + rightEdge) / 2, y: a.y + NODE_H };
  };

  const centerOf = (id: number): { x: number; y: number } => {
    const p = pos.get(id)!;
    return { x: p.x + NODE_W / 2, y: p.y };
  };

  // One bus per family (per parent unit + child row): a drop from the family,
  // a horizontal sibling bus, and a drop to each child.
  const busMap = new Map<string, BusEdge>();
  const secondary: SecondaryEdge[] = [];
  for (const u of units) {
    const hasBus = u.parentUnit !== null && u.primaryParent !== null;
    if (u.parentUnit !== null && u.primaryParent !== null) {
      const o = originOf(units[u.parentUnit]);
      const kid = centerOf(u.anchor);
      const key = `${u.parentUnit}:${kid.y}`;
      let bus = busMap.get(key);
      if (!bus) {
        bus = { x0: o.x + ox, y0: o.y + oy, busY: (o.y + kid.y) / 2 + oy, xs: [], y1: kid.y + oy };
        busMap.set(key, bus);
      }
      bus.xs.push(kid.x + ox);
    }
    // Every member's parents on a row above get a line to that member, unless
    // the bus already covers them: the primary parent (the bus drop), the
    // other member of a couple, or a side unit attached to the family (the
    // bus starts at the midpoint of the whole family block).
    for (const m of u.ids) {
      for (const pid of parentIds.get(m) ?? []) {
        if ((byId.get(pid)?.generation ?? 0) >= byId.get(m)!.generation) continue;
        if (hasBus && pid === u.primaryParent) continue;
        if (hasBus && unitOf.get(pid) === u.parentUnit && areSpouses(pid, u.primaryParent!)) continue;
        const pu = unitOf.get(pid);
        if (hasBus && pu !== undefined && units[pu].sideOf === u.parentUnit) continue;
        const pp = pos.get(pid)!;
        const kid = centerOf(m);
        secondary.push({
          x1: pp.x + NODE_W / 2 + ox,
          y1: pp.y + NODE_H + oy,
          x2: kid.x + ox,
          y2: kid.y + oy,
        });
      }
    }
  }
  const buses = [...busMap.values()].map((b) => ({ ...b, xs: [...b.xs].sort((a, z) => a - z) }));

  const marriages: Marriage[] = [];
  for (const u of units) {
    if (u.ids.length !== 2) continue;
    const a = pos.get(u.ids[0])!;
    const b = pos.get(u.ids[1])!;
    const l = a.x <= b.x ? a : b;
    const r = a.x <= b.x ? b : a;
    marriages.push({
      x1: l.x + NODE_W + ox,
      y1: l.y + NODE_H / 2 + oy,
      x2: r.x + ox,
      y2: r.y + NODE_H / 2 + oy,
    });
  }

  return {
    nodes,
    buses,
    secondary,
    marriages,
    width: maxX - minX + PAD * 2,
    height: maxY + oy + PAD,
  };
}
