// End-to-end API test against a running server.
// Usage: node scripts/e2e.mjs [baseURL]
// The admin password is read from E2E_ADMIN_PW (defaults to "admin123").
const BASE = process.argv[2] ?? "http://localhost:3000";
const ADMIN_PW = process.env.E2E_ADMIN_PW ?? "admin123";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    failures.push(name + (extra ? ` — ${extra}` : ""));
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

async function req(path, { method = "GET", body, cookie, raw = false } = {}) {
  const res = await fetch(BASE + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
  });
  const rawSetCookie = res.headers.get("set-cookie");
  const setCookie = rawSetCookie?.split(";")[0] ?? null;
  let json = null;
  let text = null;
  if (raw) {
    text = await res.text();
  } else {
    try {
      json = await res.json();
    } catch {
      /* non-JSON */
    }
  }
  return { status: res.status, json, text, cookie: setCookie, rawSetCookie, headers: res.headers };
}

console.log(`E2E against ${BASE}\n`);

// --- auth basics ---
{
  const r = await req("/api/auth/me");
  check("unauthenticated /me -> 401", r.status === 401, `got ${r.status}`);
}

let adminCookie = null;
let adminToken = null;
{
  const r = await req("/api/auth/login", { method: "POST", body: { kind: "admin", username: "admin", password: ADMIN_PW } });
  check("admin login -> 200 + cookie", r.status === 200 && !!r.cookie, `got ${r.status}`);
  check("admin cookie 30 days", (r.rawSetCookie ?? "").includes("Max-Age=2592000"), r.rawSetCookie ?? "");
  adminCookie = r.cookie;
  const me = await req("/api/auth/me", { cookie: adminCookie });
  check("admin /me role", me.status === 200 && me.json?.role === "admin", JSON.stringify(me.json));
  adminToken = me.json?.token;

  const bad = await req("/api/auth/login", { method: "POST", body: { kind: "admin", username: "admin", password: "wrong" } });
  check("admin login wrong password -> 401", bad.status === 401, `got ${bad.status}`);
}

// --- read endpoints ---
let people;
{
  const r = await req("/api/people", { cookie: adminCookie });
  people = r.json;
  check("list people (28)", r.status === 200 && Array.isArray(people) && people.length === 28, `got ${people?.length}`);
  check("people camelCase + flags", people?.[0] && "birthDate" in people[0] && "isRoot" in people[0] && "deleted" in people[0]);
}

const byName = new Map((people ?? []).map((p) => [p.name, p]));
const ruth = byName.get("Ruth Harrison");
const harold = byName.get("Harold Harrison");
const eleanor = byName.get("Eleanor Whitfield");
const frank = byName.get("Frank Whitfield");
const alice = byName.get("Alice Whitfield");
const carol = byName.get("Carol Doyle");
const quinn = byName.get("Quinn Whitfield");
const brian = byName.get("Brian Whitfield");
const peggy = byName.get("Margaret 'Peggy' Doyle");
const james = byName.get("James Harrison");
const linda = byName.get("Linda Harrison");
const emily = byName.get("Emily Harrison");

{
  const r = await req("/api/people/tree", { cookie: adminCookie });
  check("tree people+edges", r.status === 200 && r.json.people.length === 28 && r.json.edges.length > 20, `people=${r.json?.people?.length} edges=${r.json?.edges?.length}`);
  const gens = new Set(r.json.people.map((p) => p.generation));
  check("tree generations 0..3", [...gens].sort().join(",") === "0,1,2,3", `gens=${[...gens].sort().join(",")}`);
  check("tree root gen 0", r.json.people.find((p) => p.id === ruth.id)?.generation === 0);

  check("tree spouseEdges (5 pairs)", Array.isArray(r.json.spouseEdges) && r.json.spouseEdges.length === 5, `got ${r.json?.spouseEdges?.length}`);
  const pair = (a, b) => r.json.spouseEdges?.some((e) => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
  check("tree spouse pair Ruth-Harold", pair(ruth, harold));
  check("spouse shares generation (Harold gen 0)", r.json.people.find((p) => p.id === harold.id)?.generation === 0, `got ${r.json.people.find((p) => p.id === harold.id)?.generation}`);
}

{
  const r = await req("/api/people/birthdays", { cookie: adminCookie });
  check("birthdays nextNumber=29", r.status === 200 && r.json.nextNumber === 29, `got ${r.json?.nextNumber}`);
  check("birthdays returns people", r.status === 200 && Array.isArray(r.json.people) && r.json.people.length > 0);
}

// --- person detail + kinship (admin view: relationToYou null) ---
{
  const r = await req(`/api/people/${ruth.id}`, { cookie: adminCookie });
  check("ruth detail", r.status === 200 && r.json.isRoot === true && r.json.generation === 0, JSON.stringify({ gen: r.json?.generation, root: r.json?.isRoot }));
  check("ruth relationToYou null for admin", r.json?.relationToYou === null);
  check("ruth lineage length 1", r.json?.lineage?.length === 1);

  const ruthSpouses = r.json?.spouses ?? [];
  check("ruth detail spouses includes Harold", ruthSpouses.some((p) => p.id === harold.id), JSON.stringify(ruthSpouses.map((p) => p.name)));

  const haroldR = await req(`/api/people/${harold.id}`, { cookie: adminCookie });
  check("harold detail spouses includes Ruth", (haroldR.json?.spouses ?? []).some((p) => p.id === ruth.id), JSON.stringify((haroldR.json?.spouses ?? []).map((p) => p.name)));

  const aliceR = await req(`/api/people/${alice.id}`, { cookie: adminCookie });
  check("alice lineage to root (3 steps)", aliceR.json?.lineage?.length === 3, `got ${aliceR.json?.lineage?.length}`);
  const last = aliceR.json?.lineage?.[aliceR.json.lineage.length - 1];
  check("alice lineage ends at Ruth", last?.person?.name === "Ruth Harrison", last?.person?.name);
  check("alice lineage step has siblings", aliceR.json?.lineage?.[1]?.siblings?.length === 3, `got ${aliceR.json?.lineage?.[1]?.siblings?.length}`);
  check("alice detail has no spouses", Array.isArray(aliceR.json?.spouses) && aliceR.json.spouses.length === 0);
}

// --- guest login (first + last name + birthday) ---
let guestCookie = null;
{
  const r = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Alice", lastName: "Whitfield", birthday: "1988-06-15" } });
  check("guest login -> 200", r.status === 200 && !!r.cookie, `got ${r.status} ${r.json?.error ?? ""}`);
  check("guest cookie 14 days", (r.rawSetCookie ?? "").includes("Max-Age=1209600"), r.rawSetCookie ?? "");
  guestCookie = r.cookie;
  const me = await req("/api/auth/me", { cookie: guestCookie });
  check("guest /me role + person", me.json?.role === "guest" && me.json?.person?.name === "Alice Whitfield", JSON.stringify(me.json?.person));

  const wrong = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Alice", lastName: "Whitfield", birthday: "1988-06-16" } });
  check("guest login wrong birthday -> 401", wrong.status === 401, `got ${wrong.status}`);

  const unknown = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Nobody", lastName: "Here", birthday: "1990-01-01" } });
  check("guest login unknown name -> 401", unknown.status === 401, `got ${unknown.status}`);

  // case-insensitive + trimmed name
  const ci = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "  alice ", lastName: "whitfield", birthday: "1988-06-15" } });
  check("guest login case-insensitive + trimmed name", ci.status === 200, `got ${ci.status}`);
}

// --- kinship as guest Alice ---
{
  const r = await req(`/api/people/${ruth.id}`, { cookie: guestCookie });
  check("Alice->Ruth = Grandparent", r.json?.relationToYou === "Grandparent", `got ${r.json?.relationToYou}`);

  const c = await req(`/api/people/${carol.id}`, { cookie: guestCookie });
  check("Alice->Carol = Cousin", c.json?.relationToYou === "Cousin", `got ${c.json?.relationToYou}`);

  const q = await req(`/api/people/${quinn.id}`, { cookie: guestCookie });
  check("Alice->Quinn = Nephew or niece", q.json?.relationToYou === "Nephew or niece", `got ${q.json?.relationToYou}`);

  const b = await req(`/api/people/${brian.id}`, { cookie: guestCookie });
  check("Alice->Brian = Sibling", b.json?.relationToYou === "Sibling", `got ${b.json?.relationToYou}`);

  const self = await req(`/api/people/${alice.id}`, { cookie: guestCookie });
  check("Alice->Alice = You", self.json?.relationToYou === "You", `got ${self.json?.relationToYou}`);

  // spouse / in-law / step labels
  const h = await req(`/api/people/${harold.id}`, { cookie: guestCookie });
  check("Alice->Harold = Grandparent (blood beats step)", h.json?.relationToYou === "Grandparent", `got ${h.json?.relationToYou}`);

  const f = await req(`/api/people/${frank.id}`, { cookie: guestCookie });
  check("Alice->Frank = Parent (blood beats in-law)", f.json?.relationToYou === "Parent", `got ${f.json?.relationToYou}`);

  const j = await req(`/api/people/${james.id}`, { cookie: guestCookie });
  check("Alice->James = Aunt or uncle", j.json?.relationToYou === "Aunt or uncle", `got ${j.json?.relationToYou}`);

  const e = await req(`/api/people/${emily.id}`, { cookie: guestCookie });
  check("Alice->Emily = Cousin (uncle's daughter)", e.json?.relationToYou === "Cousin", `got ${e.json?.relationToYou}`);

  const l = await req(`/api/people/${linda.id}`, { cookie: guestCookie });
  check("Alice->Linda = descriptive fallback", l.json?.relationToYou === "parent's parent's child's spouse", `got ${l.json?.relationToYou}`);
}

// --- kinship as Ruth (spouse + children-in-law) ---
{
  const r = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Ruth", lastName: "Harrison", birthday: "1938-03-14" } });
  check("Ruth guest login -> 200", r.status === 200 && !!r.cookie, `got ${r.status}`);
  const ruthCookie = r.cookie;

  const h = await req(`/api/people/${harold.id}`, { cookie: ruthCookie });
  check("Ruth->Harold = Spouse", h.json?.relationToYou === "Spouse", `got ${h.json?.relationToYou}`);

  const f = await req(`/api/people/${frank.id}`, { cookie: ruthCookie });
  check("Ruth->Frank = Son-in-law", f.json?.relationToYou === "Son-in-law", `got ${f.json?.relationToYou}`);

  const l = await req(`/api/people/${linda.id}`, { cookie: ruthCookie });
  check("Ruth->Linda = Daughter-in-law", l.json?.relationToYou === "Daughter-in-law", `got ${l.json?.relationToYou}`);
}

// --- kinship as Frank (in-laws) ---
{
  const r = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Frank", lastName: "Whitfield", birthday: "1959-11-30" } });
  check("Frank guest login -> 200", r.status === 200 && !!r.cookie, `got ${r.status}`);
  const frankCookie = r.cookie;

  const ru = await req(`/api/people/${ruth.id}`, { cookie: frankCookie });
  check("Frank->Ruth = Mother-in-law", ru.json?.relationToYou === "Mother-in-law", `got ${ru.json?.relationToYou}`);

  const h = await req(`/api/people/${harold.id}`, { cookie: frankCookie });
  check("Frank->Harold = Father-in-law", h.json?.relationToYou === "Father-in-law", `got ${h.json?.relationToYou}`);

  const p = await req(`/api/people/${peggy.id}`, { cookie: frankCookie });
  check("Frank->Peggy = Sister-in-law", p.json?.relationToYou === "Sister-in-law", `got ${p.json?.relationToYou}`);
}

// --- spouse API (admin) ---
{
  const selfAdd = await req(`/api/people/${ruth.id}/spouse`, { method: "POST", cookie: adminCookie, body: { spouseId: ruth.id } });
  check("add self as spouse -> 400", selfAdd.status === 400, `got ${selfAdd.status}`);

  const dup = await req(`/api/people/${ruth.id}/spouse`, { method: "POST", cookie: adminCookie, body: { spouseId: harold.id } });
  check("duplicate spouse -> 409", dup.status === 409, `got ${dup.status}`);

  const rm = await req(`/api/people/${ruth.id}/spouse/${harold.id}`, { method: "DELETE", cookie: adminCookie });
  check("remove spouse -> 200", rm.status === 200, `got ${rm.status}`);

  const d = await req(`/api/people/${ruth.id}`, { cookie: adminCookie });
  check("ruth spouses empty after remove", (d.json?.spouses ?? []).length === 0, JSON.stringify((d.json?.spouses ?? []).map((p) => p.name)));
  const hd = await req(`/api/people/${harold.id}`, { cookie: adminCookie });
  check("harold spouses empty after remove (symmetric)", (hd.json?.spouses ?? []).length === 0);

  const re = await req(`/api/people/${ruth.id}/spouse`, { method: "POST", cookie: adminCookie, body: { spouseId: harold.id } });
  check("re-add spouse -> 200", re.status === 200, `got ${re.status}`);
  const d2 = await req(`/api/people/${ruth.id}`, { cookie: adminCookie });
  check("ruth spouses restored", (d2.json?.spouses ?? []).some((p) => p.id === harold.id));
}

// --- RBAC (guest is view-only) ---
{
  const r = await req("/api/people", { method: "POST", cookie: guestCookie, body: { name: "Nope" } });
  check("guest cannot create -> 403", r.status === 403, `got ${r.status}`);
  const g = await req("/api/settings", { cookie: guestCookie });
  check("guest cannot read settings -> 403", g.status === 403, `got ${g.status}`);
}

// --- ICS feeds with token ---
{
  const r = await req(`/api/ics/all.ics?token=${encodeURIComponent(adminToken)}`, { raw: true });
  check("all.ics via token", r.status === 200 && (r.headers.get("content-type") ?? "").includes("text/calendar") && r.text?.includes("BEGIN:VCALENDAR"), `status ${r.status}`);
  check("all.ics has events", (r.text?.match(/BEGIN:VEVENT/g) ?? []).length >= 20);

  const p = await req(`/api/ics/person/${ruth.id}.ics?token=${encodeURIComponent(adminToken)}`, { raw: true });
  check("person ics", p.status === 200 && p.text?.includes("Ruth Harrison"), `status ${p.status}`);

  const noauth = await req("/api/ics/all.ics");
  check("ics without auth -> 401", noauth.status === 401, `got ${noauth.status}`);
}

// --- CRUD + number lifecycle ---
let createdId = null;
{
  const c = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Test Person", birthDate: "1990-01-01", joinedFamilyDate: "1995-06-15", address: "1600 Pennsylvania Avenue NW, Washington, DC", legalName: "Testy McTestface" } });
  check("create person -> 201", c.status === 201, `got ${c.status} ${c.json?.error ?? ""}`);
  check("auto number = 29", c.json?.number === 29, `got ${c.json?.number}`);
  check("create keeps address + legalName", c.json?.address === "1600 Pennsylvania Avenue NW, Washington, DC" && c.json?.legalName === "Testy McTestface", JSON.stringify({ a: c.json?.address, l: c.json?.legalName }));
  check("create keeps joinedFamilyDate", c.json?.joinedFamilyDate === "1995-06-15", `got ${c.json?.joinedFamilyDate}`);
  check("create defaults deceased=false, deathDate=null", c.json?.deceased === false && c.json?.deathDate === null, JSON.stringify({ d: c.json?.deceased, dd: c.json?.deathDate }));
  createdId = c.json?.id;

  const u = await req(`/api/people/${createdId}`, { method: "PUT", cookie: adminCookie, body: { name: "Test Person II", number: 29, birthDate: "1990-01-01", joinedFamilyDate: "1995-06-15", deceased: true, deathDate: "2020-05-01", phone: "+15550000000", address: "1 Main St, Springfield, IL", legalName: null } });
  check("update person", u.status === 200 && u.json?.name === "Test Person II", JSON.stringify(u.json?.name));
  check("update sets address + clears legalName", u.json?.address === "1 Main St, Springfield, IL" && u.json?.legalName === null, JSON.stringify({ a: u.json?.address, l: u.json?.legalName }));
  check("update sets deceased + deathDate", u.json?.deceased === true && u.json?.deathDate === "2020-05-01", JSON.stringify({ d: u.json?.deceased, dd: u.json?.deathDate }));
  check("update keeps joinedFamilyDate", u.json?.joinedFamilyDate === "1995-06-15", `got ${u.json?.joinedFamilyDate}`);

  const deceasedDetail = await req(`/api/people/${createdId}`, { cookie: adminCookie });
  check("detail no longer ships nextBirthday", !("nextBirthday" in (deceasedDetail.json ?? {})));

  const bdays = await req("/api/people/birthdays", { cookie: adminCookie });
  check("deceased excluded from birthdays", !(bdays.json?.people ?? []).some((p) => p.id === createdId));

  const ics = await req(`/api/ics/all.ics?token=${encodeURIComponent(adminToken)}`, { raw: true });
  check("legal name not leaked into ICS", ics.status === 200 && !ics.text?.includes("Testy McTestface"));
  check("deceased excluded from all.ics", ics.status === 200 && !ics.text?.includes("Test Person II"));

  const icsOne = await req(`/api/ics/person/${createdId}.ics?token=${encodeURIComponent(adminToken)}`, { raw: true });
  check("deceased person ics is an empty calendar", icsOne.status === 200 && !(icsOne.text ?? "").includes("BEGIN:VEVENT"));

  const u2 = await req(`/api/people/${createdId}`, { method: "PUT", cookie: adminCookie, body: { name: "Test Person II", number: 29, birthDate: "1990-01-01", joinedFamilyDate: null, deceased: false, phone: "+15550000000", address: "1 Main St, Springfield, IL" } });
  check("un-deceased clears deathDate", u2.json?.deceased === false && u2.json?.deathDate === null, JSON.stringify({ d: u2.json?.deceased, dd: u2.json?.deathDate }));
  check("joinedFamilyDate null falls back to birthday", u2.json?.joinedFamilyDate === "1990-01-01", `got ${u2.json?.joinedFamilyDate}`);
  const aliveBdays = await req("/api/people/birthdays", { cookie: adminCookie });
  check("alive person back in birthdays", (aliveBdays.json?.people ?? []).some((p) => p.id === createdId));

  const np = await req(`/api/people/${createdId}/parents`, { method: "POST", cookie: adminCookie, body: { parentId: ruth.id } });
  check("add parent", np.status === 200, `got ${np.status} ${np.json?.error ?? ""}`);

  const d = await req(`/api/people/${createdId}`, { method: "DELETE", cookie: adminCookie });
  check("soft delete", d.status === 200, `got ${d.status}`);

  const list = await req("/api/people", { cookie: adminCookie });
  check("deleted hidden from list", !list.json.some((p) => p.id === createdId));
  const listDel = await req("/api/people?includeDeleted=true", { cookie: adminCookie });
  const deleted = listDel.json.find((p) => p.id === createdId);
  check("deleted visible to admin with flag", deleted?.deleted === true);

  const c2 = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Test Person III" } });
  check("auto number = max in use + 1 (29 again)", c2.json?.number === 29, `got ${c2.json?.number}`);

  // cleanup test people
  await req(`/api/people/${c2.json.id}`, { method: "DELETE", cookie: adminCookie });
}

// --- photo upload + serve round-trip (self-cleaning) ---
{
  const c = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Photo Test" } });
  const photoId = c.json.id;
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSOAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

  const none = await req(`/api/photos/${photoId}`);
  check("no photo yet -> 404 json", none.status === 404 && none.json?.error === "No photo.", `got ${none.status}`);

  const up = await req(`/api/people/${photoId}/photo`, { method: "POST", cookie: adminCookie, body: { dataBase64: png, mimeType: "image/png" } });
  check("upload photo -> 200", up.status === 200 && up.json?.photo === `/api/photos/${photoId}`, `got ${up.status} ${up.json?.error ?? ""}`);

  const get = await fetch(BASE + `/api/photos/${photoId}`);
  const buf = Buffer.from(await get.arrayBuffer());
  check("photo served at /api/photos/<id>", get.status === 200 && (get.headers.get("content-type") ?? "").includes("image/png") && buf.length === Buffer.from(png, "base64").length, `status ${get.status} type ${get.headers.get("content-type")} len ${buf.length}`);

  const det = await req(`/api/people/${photoId}`, { cookie: adminCookie });
  check("detail photo field", det.json?.photo === `/api/photos/${photoId}`, JSON.stringify(det.json?.photo));

  const del = await req(`/api/people/${photoId}/photo`, { method: "DELETE", cookie: adminCookie });
  check("delete photo -> 200", del.status === 200, `got ${del.status}`);
  const after = await req(`/api/photos/${photoId}`);
  check("photo gone -> 404", after.status === 404, `got ${after.status}`);

  await req(`/api/people/${photoId}`, { method: "DELETE", cookie: adminCookie });
}

// --- shared numbers ---
{
  const c = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Number Share", number: ruth.number } });
  check("duplicate number allowed -> 201", c.status === 201, `got ${c.status} ${c.json?.error ?? ""}`);
  check("duplicate number assigned", c.json?.number === ruth.number, `got ${c.json?.number}`);
  await req(`/api/people/${c.json.id}`, { method: "DELETE", cookie: adminCookie });
}

// --- step relations (temporary people, cleaned up afterwards) ---
// The seed family has no step relations (every spouse pair are the two blood
// parents of the same children), so build one: a temp parent of Alice who is
// married to Linda, plus a temp child of Linda alone.
{
  const cStep = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Temp Step Parent" } });
  const stepId = cStep.json.id;
  const cKim = await req("/api/people", { method: "POST", cookie: adminCookie, body: { name: "Kim Stepchild", birthDate: "2000-01-01" } });
  const kimId = cKim.json.id;

  const addP = await req(`/api/people/${alice.id}/parents`, { method: "POST", cookie: adminCookie, body: { parentId: stepId } });
  check("step: temp parent of Alice", addP.status === 200, `got ${addP.status}`);
  const addS = await req(`/api/people/${stepId}/spouse`, { method: "POST", cookie: adminCookie, body: { spouseId: linda.id } });
  check("step: temp parent married to Linda", addS.status === 200, `got ${addS.status}`);
  const addK = await req(`/api/people/${kimId}/parents`, { method: "POST", cookie: adminCookie, body: { parentId: linda.id } });
  check("step: Kim is Linda's child", addK.status === 200, `got ${addK.status}`);

  const l = await req(`/api/people/${linda.id}`, { cookie: guestCookie });
  check("Alice->Linda = Stepmother", l.json?.relationToYou === "Stepmother", `got ${l.json?.relationToYou}`);

  const k = await req(`/api/people/${kimId}`, { cookie: guestCookie });
  check("Alice->Kim = Stepsister", k.json?.relationToYou === "Stepsister", `got ${k.json?.relationToYou}`);

  const kimLogin = await req("/api/auth/login", { method: "POST", body: { kind: "guest", firstName: "Kim", lastName: "Stepchild", birthday: "2000-01-01" } });
  check("step: Kim guest login -> 200", kimLogin.status === 200, `got ${kimLogin.status}`);
  const back = await req(`/api/people/${alice.id}`, { cookie: kimLogin.cookie });
  check("Kim->Alice = Stepsister (symmetric)", back.json?.relationToYou === "Stepsister", `got ${back.json?.relationToYou}`);

  // cleanup
  await req(`/api/people/${kimId}/parents/${linda.id}`, { method: "DELETE", cookie: adminCookie });
  await req(`/api/people/${kimId}`, { method: "DELETE", cookie: adminCookie });
  await req(`/api/people/${stepId}/spouse/${linda.id}`, { method: "DELETE", cookie: adminCookie });
  await req(`/api/people/${alice.id}/parents/${stepId}`, { method: "DELETE", cookie: adminCookie });
  await req(`/api/people/${stepId}`, { method: "DELETE", cookie: adminCookie });

  const afterClean = await req(`/api/people/${linda.id}`, { cookie: guestCookie });
  check("step: labels back to fallback after cleanup", afterClean.json?.relationToYou === "parent's parent's child's spouse", `got ${afterClean.json?.relationToYou}`);
}

// --- admins ---
{
  const list = await req("/api/admins", { cookie: adminCookie });
  check("admin list has 1", list.status === 200 && list.json.length === 1, `got ${list.json?.length}`);

  const c = await req("/api/admins", { method: "POST", cookie: adminCookie, body: { username: "admin2", password: "password123" } });
  check("create admin2", c.status === 201, `got ${c.status} ${c.json?.error ?? ""}`);

  const login2 = await req("/api/auth/login", { method: "POST", body: { kind: "admin", username: "admin2", password: "password123" } });
  check("admin2 can log in", login2.status === 200, `got ${login2.status}`);

  const del = await req(`/api/admins/${c.json.id}`, { method: "DELETE", cookie: adminCookie });
  check("delete admin2", del.status === 200, `got ${del.status} ${del.json?.error ?? ""}`);

  const self = list.json[0];
  const selfDel = await req(`/api/admins/${self.id}`, { method: "DELETE", cookie: adminCookie });
  check("cannot delete self", selfDel.status === 400, `got ${selfDel.status}`);
}

// --- static + SPA fallback ---
{
  const r = await req("/", { raw: true });
  check("GET / serves index.html", r.status === 200 && r.text?.includes('<div id="root">'), `got ${r.status}`);
  const spa = await req("/people/12", { raw: true });
  check("SPA fallback /people/12", spa.status === 200 && spa.text?.includes('<div id="root">'), `got ${spa.status}`);
  const icon = await req("/icons/icon-192.png");
  check("PWA icon served", icon.status === 200, `got ${icon.status}`);
  const manifest = await req("/manifest.webmanifest", { raw: true });
  check("manifest served", manifest.status === 200 && manifest.text?.includes("Family Tree"), `got ${manifest.status}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log("\nFailures:");
  for (const f of failures) console.log(" - " + f);
  process.exit(1);
}
