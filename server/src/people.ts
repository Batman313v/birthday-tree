import fs from "node:fs";
import path from "node:path";
import { db, getSetting, setSetting } from "./db.js";
import { config } from "./config.js";
import { ancestorsOf } from "./kin.js";

export interface PersonRow {
  id: number;
  name: string;
  number: number | null;
  birth_date: string | null;
  joined_family_date: string | null;
  is_deceased: number;
  death_date: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  legal_name: string | null;
  photo_path: string | null;
  notes: string | null;
  is_root: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* ---------------------------------- queries ---------------------------------- */

export function getAllPeople(includeDeleted = false): PersonRow[] {
  const sql = includeDeleted
    ? "SELECT * FROM person ORDER BY name COLLATE NOCASE"
    : "SELECT * FROM person WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE";
  return db.prepare(sql).all() as PersonRow[];
}

export function getPerson(id: number, includeDeleted = false): PersonRow | null {
  const row = db.prepare("SELECT * FROM person WHERE id = ?").get(id) as PersonRow | undefined;
  if (!row) return null;
  if (!includeDeleted && row.deleted_at) return null;
  return row;
}

export function getParentsOf(id: number): PersonRow[] {
  return db
    .prepare(
      `SELECT p.* FROM person p
       JOIN parent_child pc ON pc.parent_id = p.id
       WHERE pc.child_id = ? AND p.deleted_at IS NULL
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all(id) as PersonRow[];
}

export function getChildrenOf(id: number): PersonRow[] {
  return db
    .prepare(
      `SELECT p.* FROM person p
       JOIN parent_child pc ON pc.child_id = p.id
       WHERE pc.parent_id = ? AND p.deleted_at IS NULL
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all(id) as PersonRow[];
}

export function getSiblingsOf(id: number): PersonRow[] {
  const parents = getParentsOf(id).map((p) => p.id);
  if (parents.length === 0) return [];
  const placeholders = parents.map(() => "?").join(",");
  return db
    .prepare(
      `SELECT DISTINCT p.* FROM person p
       JOIN parent_child pc ON pc.child_id = p.id
       WHERE pc.parent_id IN (${placeholders}) AND p.id != ? AND p.deleted_at IS NULL
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all(...parents, id) as PersonRow[];
}

export function getSpousesOf(id: number): PersonRow[] {
  return db
    .prepare(
      `SELECT p.* FROM person p
       JOIN spouse s ON s.spouse_id = p.id
       WHERE s.person_id = ? AND p.deleted_at IS NULL
       ORDER BY p.name COLLATE NOCASE`,
    )
    .all(id) as PersonRow[];
}

/** parent_id -> [child ids] and person_id -> [spouse ids] for all active people. */
export function buildEdgeMaps(people: PersonRow[]): {
  parentsOf: Map<number, number[]>;
  childrenOf: Map<number, number[]>;
  spousesOf: Map<number, number[]>;
} {
  const rows = db.prepare("SELECT parent_id, child_id FROM parent_child").all() as Array<{
    parent_id: number;
    child_id: number;
  }>;
  const spouseRows = db.prepare("SELECT person_id, spouse_id FROM spouse").all() as Array<{
    person_id: number;
    spouse_id: number;
  }>;
  const active = new Set(people.map((p) => p.id));
  const parentsOf = new Map<number, number[]>();
  const childrenOf = new Map<number, number[]>();
  const spousesOf = new Map<number, number[]>();
  for (const r of rows) {
    if (!active.has(r.parent_id) || !active.has(r.child_id)) continue;
    if (!parentsOf.has(r.child_id)) parentsOf.set(r.child_id, []);
    parentsOf.get(r.child_id)!.push(r.parent_id);
    if (!childrenOf.has(r.parent_id)) childrenOf.set(r.parent_id, []);
    childrenOf.get(r.parent_id)!.push(r.child_id);
  }
  for (const r of spouseRows) {
    if (!active.has(r.person_id) || !active.has(r.spouse_id)) continue;
    if (!spousesOf.has(r.person_id)) spousesOf.set(r.person_id, []);
    spousesOf.get(r.person_id)!.push(r.spouse_id);
  }
  return { parentsOf, childrenOf, spousesOf };
}

/* ---------------------------------- numbers ---------------------------------- */

/**
 * The next auto number is always "largest number in use + 1", computed from the
 * live people, so renumbering (e.g. starting at 0) is picked up immediately.
 * (Admins may still assign an in-use number to a second person on purpose.)
 */
export function getNextNumber(): number {
  const maxUsed = (
    db.prepare("SELECT MAX(number) AS m FROM person WHERE deleted_at IS NULL").get() as { m: number | null }
  ).m;
  return (maxUsed ?? 0) + 1;
}

/* ---------------------------------- mutations ---------------------------------- */

export interface PersonInput {
  name: string;
  number: number | null;
  birthDate: string | null;
  /** Explicit joined-family date; null means "same as the birthday". */
  joinedFamilyDate: string | null;
  deceased: boolean;
  deathDate: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  legalName: string | null;
  notes: string | null;
}

/** True if any live person is currently the family root. */
function hasRoot(): boolean {
  const row = db.prepare("SELECT 1 FROM person WHERE is_root = 1 AND deleted_at IS NULL LIMIT 1").get();
  return row !== undefined;
}

export function createPerson(input: PersonInput): PersonRow {
  let number = input.number;
  if (number === null) number = getNextNumber();
  const info = db
    .prepare(
      `INSERT INTO person (name, number, birth_date, joined_family_date, is_deceased, death_date,
                           phone, email, address, legal_name, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name,
      number,
      input.birthDate,
      input.joinedFamilyDate,
      input.deceased ? 1 : 0,
      input.deathDate,
      input.phone,
      input.email,
      input.address,
      input.legalName,
      input.notes,
    );
  const person = getPerson(Number(info.lastInsertRowid))!;
  // The first person ever added becomes the family root automatically.
  if (!hasRoot()) setRoot(person.id);
  return getPerson(person.id)!;
}

export function updatePerson(id: number, input: PersonInput): PersonRow {
  const existing = getPerson(id);
  if (!existing) throw new HttpError(404, "Person not found.");
  db.prepare(
    `UPDATE person SET name = ?, number = ?, birth_date = ?, joined_family_date = ?, is_deceased = ?,
     death_date = ?, phone = ?, email = ?, address = ?, legal_name = ?, notes = ?,
     updated_at = datetime('now') WHERE id = ?`,
  ).run(
    input.name,
    input.number,
    input.birthDate,
    input.joinedFamilyDate,
    input.deceased ? 1 : 0,
    input.deathDate,
    input.phone,
    input.email,
    input.address,
    input.legalName,
    input.notes,
    id,
  );
  return getPerson(id)!;
}

export function setRoot(id: number): void {
  const person = getPerson(id);
  if (!person) throw new HttpError(404, "Person not found.");
  db.prepare("UPDATE person SET is_root = 0").run();
  db.prepare("UPDATE person SET is_root = 1 WHERE id = ?").run(id);
  setSetting("root_person_id", String(id));
}

/** Soft delete: keeps the row (and its number) so numbers are never reused. */
export function deletePerson(id: number): void {
  const person = getPerson(id);
  if (!person) throw new HttpError(404, "Person not found.");
  db.prepare("UPDATE person SET deleted_at = datetime('now') WHERE id = ?").run(id);
  db.prepare("DELETE FROM parent_child WHERE parent_id = ? OR child_id = ?").run(id, id);
  db.prepare("DELETE FROM spouse WHERE person_id = ? OR spouse_id = ?").run(id, id);
  if (person.photo_path) {
    const file = path.join(config.dataDir, person.photo_path);
    fs.rm(file, { force: true }, () => {});
  }
  if (getSetting("root_person_id") === String(id)) {
    db.prepare("UPDATE person SET is_root = 0 WHERE id = ?").run(id);
    setSetting("root_person_id", "");
  }
}

/** Add a parent link, refusing cycles and duplicates. */
export function addParent(childId: number, parentId: number): void {
  const child = getPerson(childId);
  const parent = getPerson(parentId);
  if (!child) throw new HttpError(404, "Child not found.");
  if (!parent) throw new HttpError(404, "Parent not found.");
  if (child.id === parent.id) throw new HttpError(400, "A person cannot be their own parent.");
  const { parentsOf } = buildEdgeMaps(getAllPeople());
  const childAncestors = ancestorsOf(childId, parentsOf);
  if (childAncestors.has(parentId)) {
    throw new HttpError(400, "This would create a loop in the family tree.");
  }
  db.prepare("INSERT OR IGNORE INTO parent_child (parent_id, child_id) VALUES (?, ?)").run(parentId, childId);
}

export function removeParent(childId: number, parentId: number): void {
  db.prepare("DELETE FROM parent_child WHERE parent_id = ? AND child_id = ?").run(parentId, childId);
}

/** Link two people as spouses (stored symmetrically). */
export function addSpouse(aId: number, bId: number): void {
  const a = getPerson(aId);
  const b = getPerson(bId);
  if (!a) throw new HttpError(404, "Person not found.");
  if (!b) throw new HttpError(404, "Person not found.");
  if (a.id === b.id) throw new HttpError(400, "A person cannot be their own spouse.");
  const existing = db
    .prepare("SELECT 1 FROM spouse WHERE person_id = ? AND spouse_id = ?")
    .get(aId, bId) as { 1: number } | undefined;
  if (existing) throw new HttpError(409, "These people are already linked as spouses.");
  db.prepare("INSERT INTO spouse (person_id, spouse_id) VALUES (?, ?)").run(aId, bId);
  db.prepare("INSERT INTO spouse (person_id, spouse_id) VALUES (?, ?)").run(bId, aId);
}

export function removeSpouse(aId: number, bId: number): void {
  db.prepare("DELETE FROM spouse WHERE person_id = ? AND spouse_id = ?").run(aId, bId);
  db.prepare("DELETE FROM spouse WHERE person_id = ? AND spouse_id = ?").run(bId, aId);
}

/* ---------------------------------- photos ---------------------------------- */

export function uploadPhoto(id: number, dataBase64: string, mimeType: string): string {
  const person = getPerson(id);
  if (!person) throw new HttpError(404, "Person not found.");
  const ext = PHOTO_TYPES[mimeType];
  if (!ext) throw new HttpError(400, "Unsupported image type. Use JPEG, PNG, or WebP.");
  const buffer = Buffer.from(dataBase64, "base64");
  if (buffer.length > 5 * 1024 * 1024) throw new HttpError(400, "Image too large (max 5 MB).");
  if (buffer.length === 0) throw new HttpError(400, "Empty image.");
  const relPath = `photos/${id}.${ext}`;
  fs.writeFileSync(path.join(config.dataDir, relPath), buffer);
  // Replace any previous photo file.
  if (person.photo_path && person.photo_path !== relPath) {
    fs.rm(path.join(config.dataDir, person.photo_path), { force: true }, () => {});
  }
  db.prepare("UPDATE person SET photo_path = ? WHERE id = ?").run(relPath, id);
  return relPath;
}

export function deletePhoto(id: number): void {
  const person = getPerson(id);
  if (!person) throw new HttpError(404, "Person not found.");
  if (person.photo_path) {
    fs.rm(path.join(config.dataDir, person.photo_path), { force: true }, () => {});
  }
  db.prepare("UPDATE person SET photo_path = NULL WHERE id = ?").run(id);
}

export function photoFilePath(id: number): string | null {
  const person = getPerson(id);
  if (!person?.photo_path) return null;
  const p = path.join(config.dataDir, person.photo_path);
  // A photo row can outlive its file (e.g. a data rebuild); serve as "no photo".
  return fs.existsSync(p) ? p : null;
}

/* ---------------------------------- serialization ---------------------------------- */

export function toApi(p: PersonRow) {
  return {
    id: p.id,
    name: p.name,
    number: p.number,
    birthDate: p.birth_date,
    // Effective joined-family date: the explicit value, or the birthday when none is set.
    joinedFamilyDate: p.joined_family_date ?? p.birth_date,
    deceased: p.is_deceased === 1,
    deathDate: p.death_date,
    phone: p.phone,
    email: p.email,
    address: p.address,
    legalName: p.legal_name,
    photo: p.photo_path ? `/api/photos/${p.id}` : null,
    notes: p.notes,
    isRoot: p.is_root === 1,
    deleted: p.deleted_at !== null,
  };
}
