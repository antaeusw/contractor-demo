import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "@/lib/auth-session";

// Renews the owner's login and sends visitors without one to /login. Every page
// and action also checks that the login owns the contractor (owner-auth.ts).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const session = sessionClient({
    getAll: () => request.cookies.getAll(),
    setAll: (list, headers) => {
      for (const { name, value } of list) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of list) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
    },
  });

  const { data } = await session.auth.getClaims();
  if (data?.claims) return response;

  const login = NextResponse.redirect(new URL("/login", request.url), 303);
  for (const cookie of response.cookies.getAll()) login.cookies.set(cookie);
  return login;
}

export const config = { matcher: ["/owner/:path*", "/settings/:path*"] };
