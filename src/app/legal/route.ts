import { NextResponse } from "next/server";

import type { NextRequest } from "next/server";

// The old "Project details" page. The iOS app and older links still point
// here, so it sends them on to the privacy policy. A route handler rather
// than a page, so the answer is a real redirect: a page's redirect() streams
// behind the root loading boundary and arrives as a meta refresh.
export const GET = (request: NextRequest) =>
  NextResponse.redirect(new URL("/privacy", request.url), 308);
