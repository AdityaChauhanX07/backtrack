// Calls this desk's own server.

export class DeskError extends Error {
  constructor(message, field, status) {
    super(message);
    this.field = field;
    this.status = status;
  }
}

const API = new URL("../api/", import.meta.url);

export async function api(path, { body, method = body ? "POST" : "GET", csrf } = {}) {
  let response;
  try {
    response = await fetch(new URL(path, API), {
      method,
      headers: { ...(body && { "Content-Type": "application/json" }), ...(csrf && { "X-CSRF": csrf }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new DeskError("The desk's server didn't answer. Try again in a minute.");
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new DeskError(answer.error ?? "The desk had a problem. Try again in a minute.", answer.field, response.status);
  return answer;
}

export const search = (query) =>
  api(`search?${new URLSearchParams(Object.entries(query).filter(([key, value]) => key !== "olpk" && value?.length).map(([key, value]) => [key, String(value)]))}`);
