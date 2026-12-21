import { NextResponse, type NextRequest } from "next/server";
import { isOwner } from "@/lib/owner-auth";

// Asks for the owner password before showing any /owner page.
export function proxy(request: NextRequest) {
  if (isOwner(request.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Zona privada. Se necesita la contraseña.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Zona privada", charset="UTF-8"',
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export const config = { matcher: "/owner/:path*" };
