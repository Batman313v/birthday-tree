/**
 * Optional demo data: seeds a sample 4-generation family (~25 people) so the
 * tree, kinship, and birthday features can be tried immediately.
 *
 * Usage: npm run seed:demo   (only runs when the person table is empty)
 */
import { db } from "../db.js";

const count = (db.prepare("SELECT COUNT(*) AS c FROM person").get() as { c: number }).c;
if (count > 0) {
  console.log("Person table is not empty — demo seed skipped. Delete the data directory to start fresh.");
  process.exit(1);
}

interface Seed {
  name: string;
  number: number;
  birth: string | null;
  phone?: string;
  email?: string;
  notes?: string;
  parents: string[]; // names
  spouses?: string[]; // names (stored symmetrically)
}

const seeds: Seed[] = [
  // Generation 0
  { name: "Ruth Harrison", number: 1, birth: "1938-03-14", phone: "+15551000001", email: "ruth.harrison@example.com", notes: "The matriarch. Founded the family group chat in 2019.", parents: [], spouses: ["Harold Harrison"] },
  { name: "Harold Harrison", number: 2, birth: "1935-07-02", parents: [] },

  // Generation 1 — Ruth's children and their spouses
  { name: "Eleanor Whitfield", number: 4, birth: "1961-05-22", phone: "+15551000004", email: "eleanor.w@example.com", parents: ["Ruth Harrison", "Harold Harrison"], spouses: ["Frank Whitfield"] },
  { name: "Frank Whitfield", number: 5, birth: "1959-11-30", parents: [] },
  { name: "Margaret 'Peggy' Doyle", number: 7, birth: "1963-09-08", phone: "+15551000007", parents: ["Ruth Harrison", "Harold Harrison"], spouses: ["Robert Doyle"] },
  { name: "Robert Doyle", number: 8, birth: "1960-01-17", parents: [] },
  { name: "James Harrison", number: 3, birth: "1965-12-01", phone: "+15551000003", email: "james.harrison@example.com", parents: ["Ruth Harrison", "Harold Harrison"], spouses: ["Linda Harrison"] },
  { name: "Linda Harrison", number: 9, birth: "1966-04-25", parents: [] },
  { name: "Thomas Harrison", number: 6, birth: "1968-08-19", parents: ["Ruth Harrison", "Harold Harrison"], spouses: ["Susan Marsh"] },
  { name: "Susan Marsh", number: 10, birth: "1970-02-11", parents: [] },

  // Generation 2
  { name: "Alice Whitfield", number: 11, birth: "1988-06-15", phone: "+15551000011", email: "alice.w@example.com", parents: ["Eleanor Whitfield", "Frank Whitfield"] },
  { name: "Brian Whitfield", number: 12, birth: "1990-10-03", parents: ["Eleanor Whitfield", "Frank Whitfield"] },
  { name: "Carol Doyle", number: 13, birth: "1987-03-27", phone: "+15551000013", parents: ["Margaret 'Peggy' Doyle", "Robert Doyle"] },
  { name: "David Doyle", number: 14, birth: "1992-07-12", parents: ["Margaret 'Peggy' Doyle", "Robert Doyle"] },
  { name: "Emily Harrison", number: 15, birth: "1991-01-09", phone: "+15551000015", email: "emily.c@example.com", parents: ["James Harrison", "Linda Harrison"] },
  { name: "Frank Harrison Jr.", number: 16, birth: "1994-11-21", parents: ["James Harrison", "Linda Harrison"] },
  { name: "Grace Harrison", number: 17, birth: "1997-05-05", parents: ["James Harrison", "Linda Harrison"] },
  { name: "Henry Harrison", number: 18, birth: "1993-09-14", parents: ["Thomas Harrison", "Susan Marsh"] },
  { name: "Irene Marsh", number: 19, birth: "1996-12-24", parents: ["Thomas Harrison", "Susan Marsh"] },

  // Generation 3
  { name: "Olivia Whitfield", number: 20, birth: "2015-04-02", parents: ["Alice Whitfield"] },
  { name: "Paul Whitfield", number: 21, birth: "2018-08-18", parents: ["Alice Whitfield"] },
  { name: "Quinn Whitfield", number: 22, birth: "2016-02-29", parents: ["Brian Whitfield"] },
  { name: "Rachel Doyle", number: 23, birth: "2014-06-30", parents: ["Carol Doyle"] },
  { name: "Sam Doyle", number: 24, birth: "2019-10-10", parents: ["Carol Doyle", "David Doyle"] },
  { name: "Tina Doyle", number: 25, birth: "2017-01-25", parents: ["David Doyle"] },
  { name: "Uma Harrison", number: 26, birth: "2013-11-07", parents: ["Emily Harrison"] },
  { name: "Victor Harrison", number: 27, birth: "2020-03-03", parents: ["Emily Harrison"] },
  { name: "Wendy Harrison", number: 28, birth: "2016-07-22", parents: ["Henry Harrison"] },
];

const insert = db.prepare(
  "INSERT INTO person (name, number, birth_date, phone, email, notes) VALUES (?, ?, ?, ?, ?, ?)",
);
const byName = new Map<string, number>();

const run = db.transaction(() => {
  for (const s of seeds) {
    const info = insert.run(s.name, s.number, s.birth, s.phone ?? null, s.email ?? null, s.notes ?? null);
    byName.set(s.name, Number(info.lastInsertRowid));
  }
  for (const s of seeds) {
    for (const parentName of s.parents) {
      const parentId = byName.get(parentName);
      if (parentId === undefined) throw new Error(`Unknown parent: ${parentName}`);
      db.prepare("INSERT OR IGNORE INTO parent_child (parent_id, child_id) VALUES (?, ?)").run(
        parentId,
        byName.get(s.name)!,
      );
    }
  }
  for (const s of seeds) {
    for (const spouseName of s.spouses ?? []) {
      const spouseId = byName.get(spouseName);
      if (spouseId === undefined) throw new Error(`Unknown spouse: ${spouseName}`);
      const selfId = byName.get(s.name)!;
      db.prepare("INSERT OR IGNORE INTO spouse (person_id, spouse_id) VALUES (?, ?)").run(selfId, spouseId);
      db.prepare("INSERT OR IGNORE INTO spouse (person_id, spouse_id) VALUES (?, ?)").run(spouseId, selfId);
    }
  }
  db.prepare("UPDATE person SET is_root = 1 WHERE name = 'Ruth Harrison'").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('root_person_id', ?)").run(String(byName.get("Ruth Harrison")));
});

run();
console.log(`Seeded ${seeds.length} people and their family links.`);
