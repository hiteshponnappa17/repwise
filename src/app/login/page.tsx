"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail, ArrowLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { APP_NAME, APP_TAGLINE, MARKETING_SITE_URL, MARKETING_SITE_LABEL } from "@/lib/site-config";

function getSafeCallbackUrl(url: string | null): string {
  const defaultUrl = "/dashboard";
  if (!url) return defaultUrl;
  
  if (
    url.startsWith("/") &&
    !url.startsWith("//") &&
    !url.toLowerCase().startsWith("/\\") &&
    !url.includes(":")
  ) {
    return url;
  }
  
  return defaultUrl;
}

const FEATURES = [
  "Track members and payments effortlessly",
  "Membership expiry and renewal tracking",
  "Bills, receipts and outstanding balances",
  "Multi-gym support for chains",
];

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const [contactNumber, setContactNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        contactNumber,
        password,
        remember: rememberMe ? "true" : "false",
        redirect: false,
      });

      if (result?.error) {
        setError("Invalid contact number or password");
      } else if (result?.ok) {
        window.location.href = callbackUrl;
      } else {
        setError("Login failed. Please try again.");
      }
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Form */}
      <div className="flex flex-1 flex-col">
        <header className="p-6">
          {MARKETING_SITE_URL ? (
            <a
              href={MARKETING_SITE_URL}
              className="inline-flex items-center gap-2 rounded-md text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Back to {MARKETING_SITE_LABEL}
            </a>
          ) : null}
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-8">
          <div className="w-full max-w-[26rem]">
            <div className="mb-8">
              <div className="mb-6 inline-flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-6">
                    <path
                      d="M4 9.5 9.5 4l10.5 10.5L14.5 20 4 9.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m8.5 12.5 3 3M12 9l3 3"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span className="leading-tight">
                  <span className="block text-lg font-semibold tracking-tight">{APP_NAME}</span>
                  <span className="block text-[11px] text-muted-foreground">{APP_TAGLINE}</span>
                </span>
              </div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sign in</h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Welcome back. Use the details your gym gave you.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
              <OAuthButtons
                callbackUrl={callbackUrl}
                disabled={isLoading}
                dividerLabel="or sign in with email"
              />

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="contactNumber">Email or phone</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input
                      id="contactNumber"
                      type="text"
                      name="contactNumber"
                      autoComplete="username"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      required
                      aria-required
                      aria-invalid={error ? true : undefined}
                      className="h-10 pl-9"
                      placeholder="you@example.com or phone number"
                      aria-describedby={error ? "login-error" : undefined}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="password">Password</Label>
                    <Link
                      href="/forgot-password"
                      className="rounded text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      aria-required
                      aria-invalid={error ? true : undefined}
                      className="h-10 pl-9 pr-10"
                      placeholder="Enter your password"
                      aria-describedby={error ? "login-error" : undefined}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden />
                      ) : (
                        <Eye className="size-4" aria-hidden />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(v) => setRememberMe(v === true)}
                    className="mt-0.5"
                    aria-describedby="remember-hint"
                  />
                  <div className="grid gap-0.5 leading-tight">
                    <Label htmlFor="remember" className="cursor-pointer text-[13px] font-normal">
                      Remember me for 30 days
                    </Label>
                    <p id="remember-hint" className="text-xs text-muted-foreground">
                      When off, your session expires sooner on this device.
                    </p>
                  </div>
                </div>

                {error && (
                  <div
                    id="login-error"
                    role="alert"
                    className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
                  >
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isLoading}
                  size="lg"
                  className="w-full"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Signing in…
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>
            </div>

            <p className="mt-6 text-center text-[13px] text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="font-medium text-primary underline-offset-4 hover:underline">
                Sign up free
              </Link>
            </p>
          </div>
        </main>

        <footer className="space-y-1.5 p-6 text-center">
          <p className="text-xs text-muted-foreground">
            By signing in, you agree to our{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
              Privacy Policy
            </Link>
            .
          </p>
          <p className="text-xs text-muted-foreground/70">
            © 2026 {APP_NAME}. All rights reserved.
          </p>
        </footer>
      </div>

      {/* Brand panel (desktop only) */}
      <aside className="relative hidden w-[46%] max-w-[640px] flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2 text-[13px] text-sidebar-foreground/60">
          <span className="size-1.5 rounded-full bg-sidebar-primary" aria-hidden />
          Built for the front desk
        </div>

        <div className="max-w-md">
          <h2 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.03em] text-sidebar-foreground">
            Run the gym floor, not the paperwork.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-sidebar-foreground/70">
            Members, payments, renewals and bills in one place, so the desk can answer
            any question in seconds.
          </p>

          <ul className="mt-8 space-y-3">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-[13px] text-sidebar-foreground/85">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-primary">
                  <Check className="size-3" aria-hidden />
                </span>
                {feature}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-sidebar-foreground/45">
          {APP_NAME} · {APP_TAGLINE}
        </p>
      </aside>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          <span className="text-[13px]">Loading…</span>
        </div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
