/**
 * Authenticated security verification for Repwise.
 *
 * Drives the real HTTP surface: NextAuth CSRF + credentials callback, cookie sessions, member
 * admission, payment, attendance, Excel export, RBAC, tenant isolation, password-reset replay,
 * session revocation, account deactivation, sign-out and rate limiting.
 *
 * Requires the dev server running on BASE_URL and fixtures from create-test-fixtures.ts.
 * Development-only: the password-reset step reads the token from the response, which the app
 * exposes only when EXPOSE_DEV_RESET_TOKEN=true.
 *
 *   node scripts/security/security-e2e.mjs
 */
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import prismaPkg from "@prisma/client";

const { PrismaClient } = prismaPkg;
const prisma = new PrismaClient();

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const creds = JSON.parse(
  fs.readFileSync(path.resolve(".security-test/credentials.json"), "utf8"),
);
const results = [];
const failures = [];

function record(id, status, detail) {
  results.push({ id, status, detail });
  if (status === "FAIL") failures.push(id);
  console.log(`[${status}] ${id} — ${detail}`);
}

async function check(id, fn) {
  try {
    const { pass, detail } = await fn();
    record(id, pass ? "PASS" : "FAIL", detail);
  } catch (error) {
    record(id, "FAIL", `threw: ${error.message}`);
  }
}

class Jar {
  constructor() {
    this.cookies = new Map();
    this.rawSetCookies = [];
  }
  absorb(response) {
    const list = response.headers.getSetCookie?.() ?? [];
    for (const sc of list) {
      this.rawSetCookies.push(sc);
      const [pair] = sc.split(";");
      const idx = pair.indexOf("=");
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (!value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async fetch(url, options = {}) {
    const headers = new Headers(options.headers ?? {});
    if (this.cookies.size > 0) headers.set("cookie", this.header());
    const response = await fetch(url, { ...options, headers, redirect: options.redirect ?? "manual" });
    this.absorb(response);
    return response;
  }
}

async function readBody(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function api(jar, route, options = {}) {
  const headers = new Headers(options.headers ?? {});
  let body = options.body;
  if (options.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.json);
  }
  const response = await jar.fetch(`${BASE}${route}`, { ...options, headers, body });
  const parsed = await readBody(response);
  return { status: response.status, headers: response.headers, body: parsed, raw: response };
}

async function signIn(contactNumber, password) {
  const jar = new Jar();
  const csrf = await api(jar, "/api/auth/csrf");
  const form = new URLSearchParams({
    csrfToken: csrf.body.csrfToken,
    contactNumber,
    password,
    remember: "false",
    callbackUrl: `${BASE}/dashboard`,
  });
  const response = await jar.fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "manual",
  });
  const session = await api(jar, "/api/auth/session");
  const cookies = jar.rawSetCookies.join("\n");
  const sessionCookie = jar.rawSetCookies.find((c) =>
    /authjs\.session-token=|next-auth\.session-token=/.test(c),
  );
  return {
    jar,
    callbackStatus: response.status,
    session: session.body,
    authenticated: Boolean(session.body?.user?.id),
    sessionCookie,
    cookies,
  };
}

const today = new Date().toISOString().slice(0, 10);
const suffix = Date.now().toString().slice(-6);
const memberPhone = `90${suffix}${Math.floor(Math.random() * 100)}`.slice(0, 12);
const memberName = "ZZ Security Flow Member";
const injectionReference = '=HYPERLINK("http://evil.example","click")';
let createdMemberId = null;

const demoMember = await prisma.member.findFirst({ select: { id: true } }).catch(() => null);

// ---------------------------------------------------------------------------------------------
// Public surface
// ---------------------------------------------------------------------------------------------
await check("security-headers", async () => {
  const response = await fetch(`${BASE}/login`);
  const required = [
    "content-security-policy",
    "x-content-type-options",
    "x-frame-options",
    "referrer-policy",
    "permissions-policy",
  ];
  const missing = required.filter((h) => !response.headers.get(h));
  const csp = response.headers.get("content-security-policy") ?? "";
  return {
    pass: response.status === 200 && missing.length === 0 && csp.includes("frame-ancestors 'none'"),
    detail: `status=${response.status} missing=${missing.join(",") || "none"} csp=${csp.slice(0, 90)}…`,
  };
});

await check("unauthenticated-api-denied", async () => {
  const jar = new Jar();
  const members = await api(jar, "/api/members");
  const exportRes = await api(jar, "/api/export/members");
  const create = await api(jar, "/api/members", { method: "POST", json: { name: "x" } });
  return {
    pass: members.status === 401 && exportRes.status === 401 && create.status === 401,
    detail: `members=${members.status} export=${exportRes.status} create=${create.status}`,
  };
});

await check("unauthenticated-dashboard-redirect", async () => {
  const jar = new Jar();
  const response = await jar.fetch(`${BASE}/dashboard`);
  const location = response.headers.get("location") ?? "";
  return {
    pass: response.status === 307 && location.includes("/login"),
    detail: `status=${response.status} location=${location}`,
  };
});

// ---------------------------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------------------------
const adminSession = await signIn(creds.admin.contactNumber, creds.password);
await check("admin-sign-in", async () => ({
  pass:
    adminSession.authenticated &&
    adminSession.session.user.role === "ADMIN" &&
    adminSession.session.user.id === creds.admin.id,
  detail: `callback=${adminSession.callbackStatus} user=${adminSession.session?.user?.id} role=${adminSession.session?.user?.role}`,
}));

await check("session-cookie-hardened", async () => {
  const cookie = adminSession.sessionCookie ?? "";
  return {
    pass: /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie) && !/SameSite=None/i.test(cookie),
    detail: cookie.replace(/=[^;]+/, "=<redacted>").slice(0, 160),
  };
});

const admin = adminSession.jar;

await check("authorized-members-list", async () => {
  const response = await api(admin, "/api/members?limit=5");
  return { pass: response.status === 200, detail: `status=${response.status}` };
});

// ---------------------------------------------------------------------------------------------
// Business flows
// ---------------------------------------------------------------------------------------------
await check("member-admission", async () => {
  const response = await api(admin, "/api/members", {
    method: "POST",
    json: {
      name: memberName,
      phone: memberPhone,
      startDate: today,
      amount: 1000,
      paymentMethod: "CASH",
      planId: "sectest-monthly",
    },
  });
  createdMemberId = response.body?.data?.id ?? response.body?.id ?? null;
  return {
    pass: response.status === 201 && Boolean(createdMemberId),
    detail: `status=${response.status} memberId=${createdMemberId} body=${JSON.stringify(response.body).slice(0, 160)}`,
  };
});

await check("duplicate-member-rejected", async () => {
  const response = await api(admin, "/api/members", {
    method: "POST",
    json: {
      name: "ZZ Security Flow Duplicate",
      phone: memberPhone,
      startDate: today,
      amount: 1000,
      paymentMethod: "CASH",
      planId: "sectest-monthly",
    },
  });
  return {
    pass: response.status === 400 || response.status === 409,
    detail: `status=${response.status}`,
  };
});

await check("payment-creation", async () => {
  if (!createdMemberId) return { pass: false, detail: "no member created" };
  const response = await api(admin, "/api/payments", {
    method: "POST",
    json: {
      memberId: createdMemberId,
      amount: 750,
      paymentMethod: "UPI",
      paymentDate: new Date().toISOString(),
      planId: "sectest-monthly",
      reference: injectionReference,
    },
  });
  return {
    pass: response.status === 201,
    detail: `status=${response.status} body=${JSON.stringify(response.body).slice(0, 160)}`,
  };
});

await check("payment-history", async () => {
  const response = await api(admin, `/api/payments?memberId=${createdMemberId}&limit=10`);
  const data = response.body?.payments ?? response.body?.data ?? response.body;
  const rows = Array.isArray(data) ? data : (data?.payments ?? []);
  const hasInjected = JSON.stringify(rows).includes("HYPERLINK");
  return {
    pass: response.status === 200 && hasInjected,
    detail: `status=${response.status} rows=${rows.length} referenceRoundTrip=${hasInjected}`,
  };
});

await check("attendance-checkin", async () => {
  if (!createdMemberId) return { pass: false, detail: "no member created" };
  const first = await api(admin, "/api/attendance", {
    method: "POST",
    json: { memberId: createdMemberId, method: "MANUAL" },
  });
  const duplicate = await api(admin, "/api/attendance", {
    method: "POST",
    json: { memberId: createdMemberId, method: "MANUAL" },
  });
  const history = await api(admin, `/api/attendance?memberId=${createdMemberId}`);
  return {
    pass: first.status === 200 && [200, 400, 409].includes(duplicate.status) && history.status === 200,
    detail: `first=${first.status} duplicate=${duplicate.status} history=${history.status}`,
  };
});

await check("excel-export-and-formula-injection", async () => {
  const response = await admin.fetch(`${BASE}/api/export/members?search=ZZ%20Security%20Flow`, {
    redirect: "manual",
  });
  const type = response.headers.get("content-type") ?? "";
  const buffer = Buffer.from(await response.arrayBuffer());
  let sheetRows = [];
  let neutralised = false;
  if (response.status === 200 && buffer.length > 0) {
    const wb = XLSX.read(buffer, { type: "buffer" });
    const payments = wb.Sheets.Payments;
    sheetRows = payments ? XLSX.utils.sheet_to_json(payments, { header: 1 }) : [];
    neutralised = sheetRows.flat().some((cell) => typeof cell === "string" && cell.startsWith("'="));
  }
  return {
    pass:
      response.status === 200 &&
      type.includes("spreadsheetml") &&
      buffer.length > 4000 &&
      sheetRows.length > 1 &&
      neutralised,
    detail: `status=${response.status} bytes=${buffer.length} paymentRows=${Math.max(0, sheetRows.length - 1)} neutralised=${neutralised}`,
  };
});

// ---------------------------------------------------------------------------------------------
// Authorization
// ---------------------------------------------------------------------------------------------
const staffSession = await signIn(creds.staff.contactNumber, creds.password);
await check("staff-sign-in", async () => ({
  pass: staffSession.authenticated && staffSession.session.user.role === "SUB_ADMIN",
  detail: `authenticated=${staffSession.authenticated} role=${staffSession.session?.user?.role}`,
}));
const staff = staffSession.jar;

await check("staff-read-allowed", async () => {
  const response = await api(staff, "/api/members?limit=1");
  return { pass: response.status === 200, detail: `status=${response.status}` };
});

await check("staff-write-denied", async () => {
  const response = await api(staff, "/api/members", {
    method: "POST",
    json: {
      name: "ZZ Security Staff Write",
      phone: "9000000999",
      startDate: today,
      amount: 1000,
      paymentMethod: "CASH",
    },
  });
  return {
    pass: response.status === 403,
    detail: `status=${response.status} code=${response.body?.code ?? ""}`,
  };
});

await check("staff-admin-api-denied", async () => {
  const response = await api(staff, `/api/users/${creds.staff.id}`);
  return { pass: response.status === 403 || response.status === 401, detail: `status=${response.status}` };
});

await check("cross-tenant-member-read-denied", async () => {
  if (!demoMember?.id) return { pass: false, detail: "no member outside test tenant to probe" };
  const response = await api(admin, `/api/members/${demoMember.id}`);
  const detail = `status=${response.status}`;
  // 404 is the tenant-safe answer; 403 also acceptable. 200 would be an IDOR.
  return { pass: response.status === 404 || response.status === 403, detail };
});

await check("cross-tenant-attendance-denied", async () => {
  if (!demoMember?.id) return { pass: false, detail: "no member outside test tenant to probe" };
  const response = await api(admin, "/api/attendance", {
    method: "POST",
    json: { memberId: demoMember.id, method: "MANUAL" },
  });
  return {
    pass: response.status === 404 || response.status === 403,
    detail: `status=${response.status}`,
  };
});

// ---------------------------------------------------------------------------------------------
// Password reset: single use + all outstanding tokens burned
// ---------------------------------------------------------------------------------------------
const newStaffPassword = `Rotated-${creds.password}`;
let resetTokenOne = null;
let resetTokenTwo = null;

await check("password-reset-request", async () => {
  const jar = new Jar();
  const first = await api(jar, "/api/auth/password-reset", {
    method: "POST",
    json: { contactNumber: creds.staff.contactNumber },
  });
  const second = await api(jar, "/api/auth/password-reset", {
    method: "POST",
    json: { contactNumber: creds.staff.contactNumber },
  });
  resetTokenOne = first.body?.resetUrl?.split("token=")[1] ?? null;
  resetTokenTwo = second.body?.resetUrl?.split("token=")[1] ?? null;
  return {
    pass: first.status === 200 && Boolean(resetTokenOne) && Boolean(resetTokenTwo),
    detail: `status=${first.status}/${second.status} tokensIssued=${Boolean(resetTokenOne) && Boolean(resetTokenTwo)}`,
  };
});

await check("password-reset-single-use", async () => {
  const jar = new Jar();
  const apply = await api(jar, "/api/auth/password-reset", {
    method: "PUT",
    json: { token: resetTokenOne, password: newStaffPassword },
  });
  const replay = await api(jar, "/api/auth/password-reset", {
    method: "PUT",
    json: { token: resetTokenOne, password: `${newStaffPassword}-replay` },
  });
  const olderOutstanding = await api(jar, "/api/auth/password-reset", {
    method: "PUT",
    json: { token: resetTokenTwo, password: `${newStaffPassword}-older` },
  });
  return {
    pass: apply.status === 200 && replay.status === 400 && olderOutstanding.status === 400,
    detail: `apply=${apply.status} replay=${replay.status} olderOutstanding=${olderOutstanding.status}`,
  };
});

await check("sign-in-after-reset", async () => {
  const session = await signIn(creds.staff.contactNumber, newStaffPassword);
  return {
    pass: session.authenticated && session.session.user.id === creds.staff.id,
    detail: `authenticated=${session.authenticated}`,
  };
});

// ---------------------------------------------------------------------------------------------
// Revocation: deactivation + password rotation, one propagation window
// ---------------------------------------------------------------------------------------------
const rotatedAdminPassword = `Rotated-${creds.password}`;
const adminBeforeChange = admin;

await check("deactivate-staff", async () => {
  const response = await api(adminBeforeChange, `/api/users/${creds.staff.id}`, {
    method: "PUT",
    json: { isActive: false },
  });
  return { pass: response.status === 200, detail: `status=${response.status}` };
});

await check("rotate-admin-password", async () => {
  const response = await api(adminBeforeChange, `/api/users/${creds.admin.id}`, {
    method: "PUT",
    json: { password: rotatedAdminPassword },
  });
  return { pass: response.status === 200, detail: `status=${response.status}` };
});

console.log("Waiting 62s for the session revalidation window (AUTH_SESSION_REVALIDATE_MS default 60s)…");
await new Promise((resolve) => setTimeout(resolve, 62_000));

await check("deactivated-session-revoked", async () => {
  const response = await api(staff, "/api/members?limit=1");
  return {
    pass: response.status === 401 || response.status === 403,
    detail: `status=${response.status} code=${response.body?.code ?? ""}`,
  };
});

await check("deactivated-user-cannot-sign-in", async () => {
  const session = await signIn(creds.staff.contactNumber, newStaffPassword);
  return { pass: !session.authenticated, detail: `authenticated=${session.authenticated}` };
});

await check("password-change-revokes-old-session", async () => {
  const response = await api(adminBeforeChange, "/api/members?limit=1");
  return {
    pass: response.status === 401,
    detail: `status=${response.status}`,
  };
});

const rotatedAdminSession = await signIn(creds.admin.contactNumber, rotatedAdminPassword);
await check("sign-in-with-rotated-password", async () => ({
  pass: rotatedAdminSession.authenticated,
  detail: `authenticated=${rotatedAdminSession.authenticated}`,
}));

// ---------------------------------------------------------------------------------------------
// Restore fixtures, sign-out, rate limit
// ---------------------------------------------------------------------------------------------
const adminAfter = rotatedAdminSession.jar;

await check("restore-fixtures", async () => {
  const staffRestore = await api(adminAfter, `/api/users/${creds.staff.id}`, {
    method: "PUT",
    json: { isActive: true, password: creds.password },
  });
  const adminRestore = await api(adminAfter, `/api/users/${creds.admin.id}`, {
    method: "PUT",
    json: { password: creds.password },
  });
  return {
    pass: staffRestore.status === 200 && adminRestore.status === 200,
    detail: `staff=${staffRestore.status} admin=${adminRestore.status}`,
  };
});

await check("sign-out", async () => {
  const csrf = await api(adminAfter, "/api/auth/csrf");
  const form = new URLSearchParams({
    csrfToken: csrf.body.csrfToken,
    callbackUrl: `${BASE}/login`,
  });
  await adminAfter.fetch(`${BASE}/api/auth/signout`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "manual",
  });
  const session = await api(adminAfter, "/api/auth/session");
  return {
    pass: !session.body?.user,
    detail: `sessionUser=${session.body?.user?.id ?? "none"}`,
  };
});

await check("rate-limit-enforced", async () => {
  // Rate limiting lives in the route handlers, so it is only reachable once the request passes
  // the middleware session gate. Unauthenticated floods are rejected with 401 at the edge.
  const session = await signIn(creds.admin.contactNumber, creds.password);
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    const response = await api(session.jar, "/api/members", {
      method: "POST",
      json: { name: "zz-rate-limit" },
    });
    statuses.push(response.status);
  }
  return {
    pass: statuses.includes(429),
    detail: `statuses=${statuses.join(",")}`,
  };
});

// ---------------------------------------------------------------------------------------------
const summary = {
  baseUrl: BASE,
  ranAt: new Date().toISOString(),
  counts: {
    pass: results.filter((r) => r.status === "PASS").length,
    fail: results.filter((r) => r.status === "FAIL").length,
  },
  results,
};
fs.mkdirSync(path.resolve(".security-test"), { recursive: true });
fs.writeFileSync(
  path.resolve(".security-test/e2e-results.json"),
  JSON.stringify(summary, null, 2),
);
console.log(`\n${summary.counts.pass} passed, ${summary.counts.fail} failed. Results: .security-test/e2e-results.json`);
if (failures.length > 0) console.log(`Failures: ${failures.join(", ")}`);

await prisma.$disconnect();
process.exitCode = failures.length > 0 ? 1 : 0;
