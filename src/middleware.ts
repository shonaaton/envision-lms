import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

// Edge-safe middleware: uses only the Edge-compatible config (no mongoose, no bcrypt).
const { auth: middleware } = NextAuth(authConfig);

export default middleware((request) => {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", request.nextUrl.pathname);
  headers.set("x-request-method", request.method);
  return NextResponse.next({ request: { headers } });
});

export const config = {
  // Skip static assets, _next internals, and the NextAuth API itself.
  // api/socket must stay out: Next runs middleware on WebSocket upgrades too,
  // with the raw socket as the response, crashes on it, and writes an HTTP 500
  // onto the connection socket.io just accepted. The socket authenticates every
  // handshake itself (see pages/api/socket/io.ts).
  matcher: ["/((?!_next/static|_next/image|favicon|logo|stockfish|ort/|maia/|api/auth|api/socket).*)"],
};
