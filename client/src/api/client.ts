import type {
  AdminUser,
  BirthdaysResponse,
  Event,
  EventInput,
  Me,
  Person,
  PersonDetail,
  PersonInput,
  Settings,
  TreeData,
} from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  me: () => request<Me>("/api/auth/me"),
  login: (payload: Record<string, unknown>) =>
    request<{ ok: true }>("/api/auth/login", json("POST", payload)),
  logout: () => request<{ ok: true }>("/api/auth/logout", json("POST")),

  people: (params?: { search?: string; sort?: string; dir?: string; includeDeleted?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.dir) qs.set("dir", params.dir);
    if (params?.includeDeleted) qs.set("includeDeleted", "true");
    const suffix = qs.toString() ? `?${qs}` : "";
    return request<Person[]>(`/api/people${suffix}`);
  },
  person: (id: number) => request<PersonDetail>(`/api/people/${id}`),
  createPerson: (input: PersonInput) => request<Person>("/api/people", json("POST", input)),
  updatePerson: (id: number, input: PersonInput) =>
    request<Person>(`/api/people/${id}`, json("PUT", input)),
  deletePerson: (id: number) => request<{ ok: true }>(`/api/people/${id}`, { method: "DELETE" }),
  addParent: (childId: number, parentId: number) =>
    request<{ ok: true }>(`/api/people/${childId}/parents`, json("POST", { parentId })),
  removeParent: (childId: number, parentId: number) =>
    request<{ ok: true }>(`/api/people/${childId}/parents/${parentId}`, { method: "DELETE" }),
  addSpouse: (id: number, spouseId: number) =>
    request<{ ok: true }>(`/api/people/${id}/spouse`, json("POST", { spouseId })),
  removeSpouse: (id: number, spouseId: number) =>
    request<{ ok: true }>(`/api/people/${id}/spouse/${spouseId}`, { method: "DELETE" }),
  uploadPhoto: (id: number, dataBase64: string, mimeType: string) =>
    request<{ photo: string }>(`/api/people/${id}/photo`, json("POST", { dataBase64, mimeType })),
  deletePhoto: (id: number) => request<{ ok: true }>(`/api/people/${id}/photo`, { method: "DELETE" }),

  tree: () => request<TreeData>("/api/people/tree"),
  birthdays: (days = 90) => request<BirthdaysResponse>(`/api/people/birthdays?days=${days}`),

  events: () => request<Event[]>("/api/events"),
  createEvent: (input: EventInput) => request<Event>("/api/events", json("POST", input)),
  updateEvent: (id: number, input: EventInput) => request<Event>(`/api/events/${id}`, json("PUT", input)),
  deleteEvent: (id: number) => request<{ ok: true }>(`/api/events/${id}`, { method: "DELETE" }),

  settings: () => request<Settings>("/api/settings"),
  updateSettings: (input: Partial<{ appName: string; rootPersonId: number | null }>) =>
    request<{ ok: true }>("/api/settings", json("PUT", input)),

  admins: () => request<AdminUser[]>("/api/admins"),
  createAdmin: (username: string, password: string) =>
    request<AdminUser>("/api/admins", json("POST", { username, password })),
  updateAdmin: (id: number, input: { username?: string; password?: string }) =>
    request<AdminUser>(`/api/admins/${id}`, json("PUT", input)),
  deleteAdmin: (id: number) => request<{ ok: true }>(`/api/admins/${id}`, { method: "DELETE" }),

  /** ICS URLs (token in query so calendar apps can subscribe). */
  icsAllUrl: (token: string) => `/api/ics/all.ics?token=${encodeURIComponent(token)}`,
  icsPersonUrl: (token: string, id: number) => `/api/ics/person/${id}.ics?token=${encodeURIComponent(token)}`,
};
