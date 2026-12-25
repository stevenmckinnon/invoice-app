/**
 * Calls our API and gives back its JSON. A refusal throws with the message
 * the route sent, which is what the toast shows; `failure` is for the rare
 * answer that has none.
 */
export const request = async <T>(
  url: string,
  { failure = "Request failed", ...init }: RequestInit & { failure?: string } = {},
): Promise<T> => {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error ?? failure);
  }
  return res.json();
};
