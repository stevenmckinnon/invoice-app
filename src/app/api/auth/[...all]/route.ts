import { auth } from "@/lib/auth";

// Better Auth takes every method through one handler
const handler = async (request: Request) => {
  try {
    return await auth.handler(request);
  } catch (error) {
    console.error(`Better Auth ${request.method} error:`, error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
};

export { handler as GET, handler as POST };
