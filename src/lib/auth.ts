import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";
import type { JWT } from "next-auth/jwt";
import type { Session } from "next-auth";
import { encode as encodeJwt } from "@auth/core/jwt";
import { compare } from "bcryptjs";
import { prisma } from "./prisma";
import type { Role } from "@prisma/client";
import { ensureUserLinkedToDemoAccount, isDemoModeEnabled } from "@/lib/gym-scope";
import {
  checkLoginAllowed,
  recordFailedLogin,
  clearLoginAttempts,
} from "@/lib/auth-security";
import { findUserByLoginIdentifier } from "@/lib/auth/provision-owner";
import { resolveOAuthUser } from "@/lib/auth/oauth-users";

const JWT_MAX_AGE_REMEMBER_S = 30 * 24 * 60 * 60;
const JWT_MAX_AGE_SESSION_S = 24 * 60 * 60;

function jwtMaxAgeSeconds(token: unknown): number {
  if (!token || typeof token !== "object") return JWT_MAX_AGE_REMEMBER_S;
  const rememberMe = (token as { rememberMe?: boolean }).rememberMe;
  if (rememberMe === false) return JWT_MAX_AGE_SESSION_S;
  return JWT_MAX_AGE_REMEMBER_S;
}

function oauthConfigured(): boolean {
  return Boolean(
    (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) ||
      (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  );
}

/**
 * Linking a social identity to an existing account by matching email is only safe when the
 * provider proves the address. It is opt-in (ALLOW_OAUTH_EMAIL_LINKING=true) so a provider that
 * returns unverified emails cannot be used to take over a password account.
 */
const allowOAuthEmailLinking = process.env.ALLOW_OAUTH_EMAIL_LINKING === "true";

/**
 * AccountMembership is the authoritative multi-org role (ADR-002), but API permission checks read
 * `session.user.role`. Derive that claim from the active account's membership so demoting a user
 * to STAFF actually removes admin capabilities; fall back to the legacy User.role when the user
 * has no membership for their account.
 */
async function resolveEffectiveRole(
  userId: string,
  legacyRole: Role,
  accountId: string | null,
): Promise<Role> {
  if (!accountId) return legacyRole;
  const membership = await prisma.accountMembership.findUnique({
    where: { userId_accountId: { userId, accountId } },
    select: { role: true, isActive: true },
  });
  if (!membership?.isActive) return legacyRole;
  return membership.role === "STAFF" ? "SUB_ADMIN" : "ADMIN";
}

const googleProvider =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? Google({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        allowDangerousEmailAccountLinking: allowOAuthEmailLinking,
      })
    : null;

const githubProvider =
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
    ? GitHub({
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        allowDangerousEmailAccountLinking: allowOAuthEmailLinking,
      })
    : null;

const nextAuth = NextAuth({
  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: JWT_MAX_AGE_REMEMBER_S,
  },
  jwt: {
    encode: async (params) =>
      encodeJwt({
        ...params,
        maxAge: jwtMaxAgeSeconds(params.token),
      }),
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    ...(googleProvider ? [googleProvider] : []),
    ...(githubProvider ? [githubProvider] : []),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        contactNumber: { label: "Email or phone", type: "text" },
        password: { label: "Password", type: "password" },
        remember: { label: "Remember me", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.contactNumber || !credentials?.password) {
          throw new Error("Invalid credentials");
        }

        const identifier = credentials.contactNumber as string;

        const gate = checkLoginAllowed(identifier);
        if (!gate.allowed) {
          throw new Error(gate.message);
        }

        const rememberMe =
          credentials.remember === "true" || credentials.remember === true;

        const user = await findUserByLoginIdentifier(identifier);

        if (!user || !user.isActive) {
          recordFailedLogin(identifier);
          throw new Error("Invalid credentials");
        }

        if (!user.passwordHash) {
          recordFailedLogin(identifier);
          throw new Error("Sign in with Google or GitHub for this account");
        }

        const isPasswordValid = await compare(
          credentials.password as string,
          user.passwordHash,
        );

        if (!isPasswordValid) {
          recordFailedLogin(identifier);
          throw new Error("Invalid credentials");
        }

        if (process.env.NODE_ENV === "production" && !user.accountId) {
          throw new Error("Invalid credentials");
        }

        clearLoginAttempts(identifier);

        if (isDemoModeEnabled()) {
          await ensureUserLinkedToDemoAccount(user.id);
        }

        return {
          id: user.id,
          email: user.email ?? undefined,
          contactNumber: user.contactNumber,
          name: user.name,
          role: await resolveEffectiveRole(user.id, user.role, user.accountId),
          isActive: user.isActive,
          rememberMe,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (!account || account.provider === "credentials") {
        return true;
      }

      const email =
        (profile as { email?: string } | undefined)?.email ??
        user.email ??
        null;
      if (!email) {
        return false;
      }

      const name =
        user.name ??
        (profile as { name?: string } | undefined)?.name ??
        email.split("@")[0] ??
        "Owner";

      try {
        const dbUser = await resolveOAuthUser({
          provider: account.provider,
          providerUserId: account.providerAccountId,
          email,
          name,
        });

        if (isDemoModeEnabled()) {
          await ensureUserLinkedToDemoAccount(dbUser.id);
        }

        user.id = dbUser.id;
        user.name = dbUser.name;
        user.role = await resolveEffectiveRole(dbUser.id, dbUser.role, dbUser.accountId);
        user.isActive = dbUser.isActive;
        return true;
      } catch {
        return false;
      }
    },
    async jwt({ token, user }) {
      // How long a DB-verified claim (isActive, lastPasswordChange) may be reused before the
      // token is re-checked. 60s bounds the propagation window for deactivation and password
      // rotation; override with AUTH_SESSION_REVALIDATE_MS when a different trade-off is needed.
      const configuredRefresh = Number(process.env.AUTH_SESSION_REVALIDATE_MS);
      const REFRESH_MS =
        Number.isFinite(configuredRefresh) && configuredRefresh >= 0
          ? configuredRefresh
          : 60 * 1000;
      const now = Date.now();

      if (user) {
        return {
          ...token,
          id: user.id as string,
          role: user.role as Role,
          isActive: user.isActive !== false,
          isActiveCheckedAt: now,
          rememberMe: user.rememberMe,
        } as JWT;
      }

      if (token.id && typeof token.id === "string") {
        const checkedAt = token.isActiveCheckedAt ?? 0;
        const stale = now - checkedAt >= REFRESH_MS || token.isActive === undefined;
        if (!stale) {
          return token as JWT;
        }

        const dbUser = await prisma.user.findUnique({
          where: { id: token.id },
          select: { isActive: true, lastPasswordChange: true, accountId: true, role: true },
        });

        if (!dbUser) {
          return null;
        }

        // A password reset must invalidate sessions minted before it, otherwise a stolen JWT
        // survives the very action the user took to contain the compromise.
        // `iat` has one-second granularity, so allow a 1s tolerance: a session created in the
        // same second as the password change is new, not stale.
        const issuedAtMs = typeof token.iat === "number" ? token.iat * 1000 : 0;
        const passwordChangedAtMs = dbUser.lastPasswordChange?.getTime() ?? 0;
        if (
          passwordChangedAtMs > 0 &&
          issuedAtMs > 0 &&
          issuedAtMs + 1000 < passwordChangedAtMs
        ) {
          return null;
        }

        return {
          ...token,
          role: await resolveEffectiveRole(token.id, dbUser.role, dbUser.accountId),
          isActive: dbUser.isActive,
          isActiveCheckedAt: now,
        } as JWT;
      }

      return token as JWT;
    },
    session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role as Role;
      (session.user as { isActive?: boolean }).isActive = token.isActive;
      return session;
    },
  },
});

export const { handlers, signIn, signOut } = nextAuth;

/**
 * Every route and server component gates on `auth()`. Deactivation must therefore strip the
 * session here: the jwt callback refreshes `isActive` from the database (bounded by
 * AUTH_SESSION_REVALIDATE_MS), and a stale `true` claim must not keep a disabled account working.
 */
export async function auth(): Promise<Session | null> {
  const session = await nextAuth.auth();
  if (!session?.user) return session;
  if ((session.user as { isActive?: boolean }).isActive === false) return null;
  return session;
}

export { oauthConfigured };
