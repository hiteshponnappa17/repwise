/**
 * Signed-in smoke test for the simplified dashboard.
 *
 * Signs in through the real NextAuth credentials flow, then requests every remaining
 * dashboard route and the business export endpoint. Fails on a non-200, on any
 * "Internal Server Error" body, or on a page that renders without its key content.
 *
 * Requires the dev server on BASE_URL and fixtures from create-test-fixtures.ts.
 *   node scripts/security/route-smoke.mjs
 */
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const creds = JSON.parse(
  fs.readFileSync(path.resolve(".security-test/credentials.json"), "utf8"),
);

const cookies = new Map();
function header() {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}
function absorb(response) {
  for (const raw of response.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
}
async function get(url, options = {}) {
  const response = await fetch(`${BASE}${url}`, {
    redirect: "manual",
    ...options,
    headers: { ...(options.headers ?? {}), cookie: header() },
  });
  absorb(response);
  return response;
}

async function signIn(contactNumber, password) {
  const csrfResponse = await get("/api/auth/csrf");
  const { csrfToken } = await csrfResponse.json();
  const body = new URLSearchParams({
    csrfToken,
    contactNumber,
    password,
    callbackUrl: `${BASE}/dashboard`,
    json: "true",
  });
  const response = await get("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  return response.status;
}

const failures = [];
function record(id, pass, detail) {
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} — ${detail}`);
  if (!pass) failures.push(id);
}

const status = await signIn(creds.admin.contactNumber, creds.password);
record("sign-in", status === 200 || status === 302, `callback ${status}`);

const ROUTES = [
  ["/dashboard", ["Total members", "Revenue this month", "Expenses this month"]],
  ["/dashboard/members", []],
  ["/dashboard/members/new", []],
  ["/dashboard/trainers", []],
  ["/dashboard/leads", []],
  ["/dashboard/renewals", ["Within 7 days", "Expired", "Renewed"]],
  ["/dashboard/payments", []],
  ["/dashboard/expenses", ["Category breakdown", "Add expense"]],
  ["/dashboard/bills", []],
  ["/dashboard/analytics", ["Revenue vs expenses", "Membership distribution"]],
  ["/dashboard/export", ["Business exports"]],
  ["/dashboard/settings", []],
];

for (const [route, markers] of ROUTES) {
  const response = await get(route);
  const html = await response.text();
  const missing = markers.filter((marker) => !html.includes(marker));
  const crashed = html.includes("Internal Server Error");
  record(
    `route ${route}`,
    response.status === 200 && missing.length === 0 && !crashed,
    `status ${response.status}${missing.length ? ` missing=${missing.join(",")}` : ""}${
      crashed ? " server-error" : ""
    }`,
  );
}

for (const dataset of ["payments", "expenses", "renewals", "leads", "trainers"]) {
  const response = await get(`/api/export/data?dataset=${dataset}`);
  const type = response.headers.get("content-type") ?? "";
  const bytes = (await response.arrayBuffer()).byteLength;
  record(
    `export ${dataset}`,
    response.status === 200 && type.includes("spreadsheetml") && bytes > 1000,
    `status ${response.status} ${bytes} bytes`,
  );
}

const removed = ["/dashboard/attendance", "/dashboard/overdue", "/dashboard/workouts"];
for (const route of removed) {
  const response = await get(route);
  record(`removed ${route}`, response.status === 404, `status ${response.status}`);
}

console.log(
  failures.length === 0
    ? "\nAll route checks passed."
    : `\nFAILURES: ${failures.join(", ")}`,
);
process.exitCode = failures.length === 0 ? 0 : 1;
