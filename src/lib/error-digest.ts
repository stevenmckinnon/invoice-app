/** Server errors arrive with a digest that matches the server's log */
export const errorDigest = (error: unknown) =>
  error instanceof Error &&
  "digest" in error &&
  typeof error.digest === "string"
    ? error.digest
    : null;
