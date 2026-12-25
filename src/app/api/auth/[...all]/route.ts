import { auth } from "@/lib/auth";
import { reportFault } from "@/lib/report-fault";

// Better Auth takes every method through one handler. It answers for its own
// errors (`onAPIError` in auth.ts reports ours); this catches the rest.
const handler = async (request: Request) => {
  try {
    return await auth.handler(request);
  } catch (error) {
    await reportFault(`Better Auth ${request.method} error:`, error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
};

export { handler as GET, handler as POST };
