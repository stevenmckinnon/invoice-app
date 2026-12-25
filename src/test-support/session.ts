import { mock } from "node:test";

/** Who the stubbed session says is signed in; null is signed out */
export const session: { userId: string | null } = { userId: null };

/**
 * Stubs `getSession` so no sign-in is needed. Call it before importing the
 * route, and `mock.reset()` when done.
 */
export const stubSession = () => {
  mock.module("next/headers", {
    exports: { headers: async () => new Headers() },
  });
  mock.module("@/lib/auth", {
    exports: {
      auth: {
        api: {
          getSession: async () =>
            session.userId ? { user: { id: session.userId } } : null,
        },
      },
    },
  });
};
