import { NextResponse, type NextRequest } from "next/server";

// Sends visitors to the right page. It only checks that a session cookie exists; the backend verifies it on every request.
export function proxy(request: NextRequest) {
  if (!process.env.KOI_BACKEND_URL) return; // local development has no sign-in
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has("koi_session");
  if (pathname === "/") return signedIn ? NextResponse.redirect(new URL("/discover", request.url)) : undefined;
  if (signedIn) return;
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/", "/admin", "/discover", "/company/:path*", "/compare", "/methodology", "/reports/:path*", "/sectors/:path*"],
};
