import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicConfig, isSupabaseConfigured } from "@/lib/supabase-config";
import { sanitizeRedirectPath } from "@/lib/utils";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/books",
  "/collections",
  "/reading",
  "/read",
  "/bookmarks",
  "/highlights",
  "/notes",
  "/history",
  "/statistics",
  "/settings",
  "/search",
  "/onboarding",
];

const GUEST_ONLY_PATHS = ["/login", "/register", "/forgot-password"];
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function copySession(source: NextResponse, target: NextResponse, requestId: string): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = source.headers.get(header);
    if (value) target.headers.set(header, value);
  }
  target.headers.set("x-request-id", requestId);
  return target;
}

/** Same hardening as the server client: HttpOnly, SameSite=Lax, Secure in production. */
function hardenCookieOptions(options: Record<string, unknown> | undefined): Record<string, unknown> {
  return {
    ...(options ?? {}),
    path: typeof options?.path === "string" ? options.path : "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" ? true : Boolean(options?.secure),
  };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const protectedRoute = isProtected(pathname);

  const incomingId = request.headers.get("x-request-id");
  const requestId = incomingId && REQUEST_ID_PATTERN.test(incomingId) ? incomingId : crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  if (!isSupabaseConfigured()) {
    if (protectedRoute) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "?error=config";
      const redirect = NextResponse.redirect(url);
      redirect.headers.set("x-request-id", requestId);
      return redirect;
    }
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("x-request-id", requestId);
    return response;
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const { url, key } = getSupabasePublicConfig();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request: { headers: requestHeaders } });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, hardenCookieOptions(options as Record<string, unknown>));
        }
        for (const [headerName, headerValue] of Object.entries(headers)) {
          response.headers.set(headerName, headerValue);
        }
      },
    },
  });

  // getClaims verifies the JWT signature. Never use getSession for authorization.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string } | undefined;
  const isAuthenticated = !error && Boolean(claims?.sub);

  if (!isAuthenticated && protectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    if (pathname === "/read" || pathname.startsWith("/read/")) {
      redirectUrl.searchParams.set("next", pathname);
    }
    return copySession(response, NextResponse.redirect(redirectUrl), requestId);
  }

  if (isAuthenticated && GUEST_ONLY_PATHS.includes(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    redirectUrl.search = "";
    return copySession(response, NextResponse.redirect(redirectUrl), requestId);
  }

  // Keep the root landing page accessible; send signed-in readers from auth-only pages only.
  const nextParam = request.nextUrl.searchParams.get("next");
  if (isAuthenticated && nextParam && pathname === "/login") {
    const safe = sanitizeRedirectPath(nextParam);
    const target = new URL(safe, request.url);
    if (GUEST_ONLY_PATHS.includes(target.pathname)) {
      response.headers.set("x-request-id", requestId);
      return response;
    }
    return copySession(response, NextResponse.redirect(target), requestId);
  }

  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/books/:path*",
    "/collections/:path*",
    "/reading/:path*",
    "/read/:path*",
    "/bookmarks/:path*",
    "/highlights/:path*",
    "/notes/:path*",
    "/history/:path*",
    "/statistics/:path*",
    "/settings/:path*",
    "/search/:path*",
    "/onboarding",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/api/:path*",
  ],
};
