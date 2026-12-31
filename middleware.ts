import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const sessionUser = request.cookies.get("session_user")?.value;
  const { pathname } = request.nextUrl;

  const isProtectedRoute =
    pathname.startsWith("/overview") ||
    pathname.startsWith("/energy") ||
    pathname.startsWith("/power") ||
    pathname.startsWith("/alarms");

  // 1. Jika belum login dan mencoba membuka halaman dashboard, arahkan ke /login
  if (!sessionUser && isProtectedRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // 2. Jika sudah login tapi membuka /login atau /, arahkan ke /overview
  if (sessionUser && (pathname === "/login" || pathname === "/")) {
    return NextResponse.redirect(new URL("/overview", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/overview/:path*",
    "/energy/:path*",
    "/power/:path*",
    "/alarms/:path*",
    "/login",
  ],
};
