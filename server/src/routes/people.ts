import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import {
  HttpError,
  addParent,
  addSpouse,
  buildEdgeMaps,
  createPerson,
  deletePerson,
  deletePhoto,
  getChildrenOf,
  getPerson,
  getParentsOf,
  getSiblingsOf,
  getSpousesOf,
  getNextNumber,
  getAllPeople,
  photoFilePath,
  removeParent,
  removeSpouse,
  toApi,
  updatePerson,
  uploadPhoto,
} from "../people.js";
import { computeGenerations, lineageToRoot, relationLabel } from "../kin.js";
import { ageOn, daysUntil, formatBirthDate, nextBirthday, normalizeBirthDate } from "../dates.js";
import { parseId, requireAdmin, requireAuth } from "./middleware.js";
import { db, getSetting } from "../db.js";

const birthDateSchema = z
  .string()
  // Year is optional: YYYY[-MM[-DD]] or, without a year, MM[-DD].
  .regex(/^(\d{4}(-\d{1,2}(-\d{1,2})?)?|\d{1,2}(-\d{1,2})?)$/)
  .refine(
    (s) => {
      const parts = s.split("-");
      const hasYear = /^\d{4}$/.test(parts[0]);
      const m = hasYear ? parts[1] : parts[0];
      const d = hasYear ? parts[2] : parts[1];
      if (m && (Number(m) < 1 || Number(m) > 12)) return false;
      if (d && (Number(d) < 1 || Number(d) > 31)) return false;
      return true;
    },
    "Month must be 1-12 and day must be 1-31."
  )
  .transform((s) => normalizeBirthDate(s))
  .nullable()
  .optional();

const personSchema = z.object({
  name: z.string().trim().min(1).max(120),
  number: z.number().int().min(0).max(9999).nullable().optional(),
  birthDate: birthDateSchema,
  joinedFamilyDate: birthDateSchema,
  deceased: z.boolean().optional(),
  deathDate: birthDateSchema,
  phone: z.string().trim().max(32).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional().or(z.literal("")),
  address: z.string().trim().max(200).nullable().optional().or(z.literal("")),
  legalName: z.string().trim().max(120).nullable().optional().or(z.literal("")),
  notes: z.string().trim().max(4000).nullable().optional(),
});

/** Spouse pairs are stored symmetrically; return one row per pair (a < b). */
function dedupeSpousePairs(spousesOf: Map<number, number[]>): Array<{ a: number; b: number }> {
  const pairs: Array<{ a: number; b: number }> = [];
  for (const [a, bs] of spousesOf) {
    for (const b of bs) {
      if (a < b) pairs.push({ a, b });
    }
  }
  return pairs.sort((x, y) => x.a - y.a || x.b - y.b);
}

export function peopleRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  /* ------------------------------- list + detail ------------------------------- */

  router.get("/", (req: Request, res: Response) => {
    const { search, sort, dir, includeDeleted } = req.query as Record<string, string | undefined>;
    // Parent counts come from the full active set so the client can filter on
    // "missing parents" without an extra request per person.
    const all = getAllPeople(includeDeleted === "true" && req.session?.role === "admin");
    const { parentsOf } = buildEdgeMaps(all);
    let people = all;

    if (search) {
      const q = search.trim().toLowerCase();
      people = people.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.number !== null && String(p.number) === q),
      );
    }

    const direction = dir === "desc" ? -1 : 1;
    const now = new Date();
    people.sort((a, b) => {
      if (sort === "number") {
        return ((a.number ?? Infinity) - (b.number ?? Infinity)) * direction;
      }
      if (sort === "birthday") {
        const na = nextBirthday(a.birth_date, now)?.getTime() ?? Infinity;
        const nb = nextBirthday(b.birth_date, now)?.getTime() ?? Infinity;
        return (na - nb) * direction;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) * direction;
    });

    res.json(people.map((p) => ({ ...toApi(p), parentCount: parentsOf.get(p.id)?.length ?? 0 })));
  });

  /* ---------------------------------- admin ---------------------------------- */

  router.post("/", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = personSchema.parse(req.body);
      const person = createPerson({
        name: input.name,
        number: input.number ?? null,
        birthDate: input.birthDate ?? null,
        joinedFamilyDate: input.joinedFamilyDate ?? null,
        deceased: input.deceased ?? false,
        deathDate: input.deathDate ?? null,
        phone: input.phone ?? null,
        email: input.email || null,
        address: input.address || null,
        legalName: input.legalName || null,
        notes: input.notes ?? null,
      });
      res.status(201).json(toApi(person));
    } catch (err) {
      next(err);
    }
  });

  router.put("/:id", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      const input = personSchema.parse(req.body);
      const person = updatePerson(id, {
        name: input.name,
        number: input.number ?? null,
        birthDate: input.birthDate ?? null,
        joinedFamilyDate: input.joinedFamilyDate ?? null,
        deceased: input.deceased ?? false,
        deathDate: input.deathDate ?? null,
        phone: input.phone ?? null,
        email: input.email || null,
        address: input.address || null,
        legalName: input.legalName || null,
        notes: input.notes ?? null,
      });
      res.json(toApi(person));
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      deletePerson(id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/parents", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      const { parentId } = z.object({ parentId: z.number().int() }).parse(req.body);
      addParent(id, parentId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id/parents/:parentId", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const parentId = parseId(req.params.parentId);
      if (id === null || parentId === null) throw new HttpError(404, "Person not found.");
      removeParent(id, parentId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/spouse", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      const { spouseId } = z.object({ spouseId: z.number().int() }).parse(req.body);
      addSpouse(id, spouseId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id/spouse/:spouseId", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const spouseId = parseId(req.params.spouseId);
      if (id === null || spouseId === null) throw new HttpError(404, "Person not found.");
      removeSpouse(id, spouseId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/photo", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      const { dataBase64, mimeType } = z
        .object({ dataBase64: z.string().min(1), mimeType: z.string() })
        .parse(req.body);
      uploadPhoto(id, dataBase64, mimeType);
      res.json({ photo: `/api/photos/${id}` });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id/photo", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Person not found.");
      deletePhoto(id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  /* ---------------------------------- photos ---------------------------------- */

  router.get("/photos/:id", (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const file = id !== null ? photoFilePath(id) : null;
    if (!file) {
      res.status(404).json({ error: "No photo." });
      return;
    }
    const ext = file.split(".").pop()!;
    const types: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
    res.setHeader("Content-Type", types[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.sendFile(file);
  });

  /* ------------------------------- tree + birthdays ------------------------------- */

  router.get("/tree", (req: Request, res: Response) => {
    const all = getAllPeople();
    const { parentsOf, childrenOf, spousesOf } = buildEdgeMaps(all);
    const spousePairs = dedupeSpousePairs(spousesOf);
    const gens = computeGenerations(
      all.map((p) => ({ id: p.id, isRoot: p.is_root })),
      parentsOf,
      childrenOf,
      spousePairs,
    );
    const activeIds = new Set(all.map((p) => p.id));
    res.json({
      people: all.map((p) => ({
        id: p.id,
        name: p.name,
        number: p.number,
        generation: gens.get(p.id) ?? 1,
        photo: p.photo_path ? `/api/photos/${p.id}` : null,
        isRoot: p.is_root === 1,
      })),
      edges: (
        db.prepare("SELECT parent_id AS parent, child_id AS child FROM parent_child").all() as Array<{
          parent: number;
          child: number;
        }>
      ).filter((e) => activeIds.has(e.parent) && activeIds.has(e.child)),
      spouseEdges: spousePairs,
    });
  });

  router.get("/birthdays", (req: Request, res: Response) => {
    const days = Math.min(Number(req.query.days ?? 90), 365);
    const now = new Date();
    const all = getAllPeople().filter((p) => !p.is_deceased);
    const items = all
      .map((p) => {
        const nb = nextBirthday(p.birth_date, now);
        if (!nb) return null;
        const d = daysUntil(now, nb);
        return {
          person: toApi(p),
          daysUntil: d,
          age: ageOn(p.birth_date, nb),
          date: nb.toISOString().slice(0, 10),
          label: formatBirthDate(p.birth_date),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null && x.daysUntil <= days);
    items.sort((a, b) => a.daysUntil - b.daysUntil || a.person.name.localeCompare(b.person.name));
    res.json({
      today: items.filter((i) => i.daysUntil === 0),
      upcoming: items.filter((i) => i.daysUntil > 0),
      nextNumber: getNextNumber(),
    });
  });

  /* ---------------------------------- detail ----------------------------------
   * Registered last so static routes above (/tree, /birthdays, /photos) win.
   */

  router.get("/:id", (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (id === null) {
      res.status(404).json({ error: "Person not found." });
      return;
    }
    const person = getPerson(id);
    if (!person) {
      res.status(404).json({ error: "Person not found." });
      return;
    }

    const all = getAllPeople();
    const { parentsOf, childrenOf, spousesOf } = buildEdgeMaps(all);
    const gens = computeGenerations(
      all.map((p) => ({ id: p.id, isRoot: p.is_root })),
      parentsOf,
      childrenOf,
      dedupeSpousePairs(spousesOf),
    );
    const now = new Date();

    const viewerId =
      req.session?.role === "guest" ? req.session.personId : null;

    // The explicitly configured root(s), not "generation 0": the root's spouse
    // is relaxed onto generation 0 too, but is not the root.
    const rootIds = new Set(all.filter((p) => p.is_root).map((p) => p.id));
    const lineageIds = lineageToRoot(id, parentsOf, gens, rootIds);
    const lineage = lineageIds.map((pid) => {
      const p = getPerson(pid)!;
      const parent = getParentsOf(pid).find((x) => lineageIds.includes(x.id));
      const siblings = parent ? getSiblingsOf(pid).filter((s) => s.id !== pid) : [];
      return {
        person: toApi(p),
        // The partners of this step, so the chain can show both parents
        // (e.g. "Ruth & Frank") when one of them has a spouse on record.
        spouses: getSpousesOf(pid).map(toApi),
        siblings: siblings.map(toApi),
      };
    });

    res.json({
      ...toApi(person),
      parents: getParentsOf(id).map(toApi),
      children: getChildrenOf(id).map(toApi),
      siblings: getSiblingsOf(id).map(toApi),
      spouses: getSpousesOf(id).map(toApi),
      generation: gens.get(id) ?? 1,
      relationToYou: viewerId
        ? relationLabel(viewerId, id, parentsOf, childrenOf, spousesOf, person.name)
        : null,
      lineage,
      nextBirthday: person.is_deceased
        ? null
        : (() => {
            const nb = nextBirthday(person.birth_date, now);
            if (!nb) return null;
            return {
              date: nb.toISOString().slice(0, 10),
              daysUntil: daysUntil(now, nb),
              age: ageOn(person.birth_date, nb),
              label: formatBirthDate(person.birth_date),
            };
          })(),
    });
  });

  return router;
}

export { HttpError, getSetting };
