// The type only: loading auth loads db.ts, which must wait for ./database
import type { auth as Auth } from "@/lib/auth";

/** Signs a user up through better-auth and returns their id and cookie header */
export const signUp = async (auth: typeof Auth, label: string) => {
  const { headers, response } = await auth.api.signUpEmail({
    body: {
      email: `${label}-${Date.now()}@example.test`,
      password: "test-password-123",
      name: label,
    },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return { userId: response.user.id, cookie };
};
