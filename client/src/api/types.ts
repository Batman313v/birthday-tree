export interface Person {
  id: number;
  name: string;
  number: number | null;
  birthDate: string | null;
  /** Effective joined-family date: the explicit value, or the birthday when none is set. */
  joinedFamilyDate: string | null;
  deceased: boolean;
  deathDate: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  legalName: string | null;
  photo: string | null;
  notes: string | null;
  isRoot: boolean;
  deleted: boolean;
  /** Number of recorded parents (list endpoint only; used by the missing-parents filter). */
  parentCount?: number;
}

export interface NextBirthday {
  date: string;
  daysUntil: number;
  age: number | null;
  label: string;
}

export interface LineageStep {
  person: Person;
  spouses: Person[];
  siblings: Person[];
}

export interface PersonDetail extends Person {
  parents: Person[];
  children: Person[];
  siblings: Person[];
  spouses: Person[];
  generation: number;
  relationToYou: string | null;
  lineage: LineageStep[];
  nextBirthday: NextBirthday | null;
}

export interface TreePerson {
  id: number;
  name: string;
  number: number | null;
  generation: number;
  photo: string | null;
  isRoot: boolean;
}

export interface TreeEdge {
  parent: number;
  child: number;
}

export interface SpouseEdge {
  a: number;
  b: number;
}

export interface TreeData {
  people: TreePerson[];
  edges: TreeEdge[];
  spouseEdges: SpouseEdge[];
}

export interface BirthdayItem {
  person: Person;
  daysUntil: number;
  age: number | null;
  date: string;
  label: string;
}

export interface BirthdaysResponse {
  today: BirthdayItem[];
  upcoming: BirthdayItem[];
  nextNumber: number;
}

export type Role = "admin" | "guest";

export interface Me {
  role: Role;
  person: Person | null;
  token: string;
}

export interface Settings {
  appName: string;
  rootPerson: Person | null;
  nextNumber: number;
  memberCount: number;
}

export interface AdminUser {
  id: number;
  username: string;
  createdAt: string;
}

export interface Event {
  id: number;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM (24h), or null for an all-day event. */
  time: string | null;
  address: string | null;
}

export interface EventInput {
  title: string;
  date: string;
  time: string | null;
  address: string | null;
}

export interface PersonInput {
  name: string;
  number: number | null;
  birthDate: string | null;
  /** null = "same as the birthday". */
  joinedFamilyDate: string | null;
  deceased: boolean;
  deathDate: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  legalName: string | null;
  notes: string | null;
}
