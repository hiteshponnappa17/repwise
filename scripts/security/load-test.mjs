/**
 * Capacity check: 1,000 synthetic members in the isolated security-test gym.
 *
 * Seeds 1,000 members + memberships + payments (ids prefixed LOAD-, phones reserved), then
 * measures authenticated API latency for list, search, export, attendance and sidebar counts.
 * Only ever touches the test account created by create-test-fixtures.ts.
 *
 *   node scripts/security/load-test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import prismaPkg from "@prisma/client";

const { PrismaClient } = prismaPkg;
const prisma = new PrismaClient();

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const creds = JSON.parse(fs.readFileSync(path.resolve(".security-test/credentials.json"), "utf8"));
const TOTAL = Number(process.env.LOAD_MEMBERS ?? 1000);

class Jar {
  constructor() {
    this.cookies = new Map();
  }
  absorb(response) {
    for (const sc of response.headers.getSetCookie?.() ?? []) {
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
    const response = await fetch(url, { ...options, headers, redirect: "manual" });
    this.absorb(response);
    return response;
  }
}

async function signIn() {
  const jar = new Jar();
  const csrfResponse = await jar.fetch(`${BASE}/api/auth/csrf`);
  const { csrfToken } = await csrfResponse.json();
  const form = new URLSearchParams({
    csrfToken,
    contactNumber: creds.admin.contactNumber,
    password: creds.password,
    remember: "false",
    callbackUrl: `${BASE}/dashboard`,
  });
  await jar.fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "manual",
  });
  const session = await (await jar.fetch(`${BASE}/api/auth/session`)).json();
  if (!session?.user?.id) throw new Error("load test could not sign in");
  return jar;
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

async function seed() {
  await prisma.member.deleteMany({
    where: { gymId: creds.gymId, id: { startsWith: "LOAD-" } },
  });

  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 30);

  const members = [];
  const memberships = [];
  const payments = [];
  for (let i = 0; i < TOTAL; i++) {
    const n = String(i).padStart(5, "0");
    const id = `LOAD-${n}`;
    members.push({
      id,
      gymId: creds.gymId,
      name: `ZZ Load Member ${n}`,
      phone: `91${String(7000000000 + i)}`,
      status: "ACTIVE",
      joinDate: start,
      createdById: creds.admin.id,
    });
    memberships.push({
      gymId: creds.gymId,
      memberId: id,
      planId: "sectest-monthly",
      startDate: start,
      endDate: end,
      amount: 1000,
    });
    payments.push({
      gymId: creds.gymId,
      memberId: id,
      amount: 1000,
      method: "CASH",
      status: "COMPLETED",
      receivedById: creds.admin.id,
      receivedAt: start,
      planId: "sectest-monthly",
    });
  }

  await prisma.member.createMany({ data: members, skipDuplicates: true });
  await prisma.membership.createMany({ data: memberships, skipDuplicates: true });
  await prisma.payment.createMany({ data: payments });
  return { members: members.length, memberships: memberships.length, payments: payments.length };
}

async function time(jar, route, iterations) {
  const samples = [];
  let lastStatus = 0;
  let bytes = 0;
  for (let i = 0; i < iterations; i++) {
    const started = performance.now();
    const response = await jar.fetch(`${BASE}${route}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    samples.push(performance.now() - started);
    lastStatus = response.status;
    bytes = buffer.length;
  }
  return {
    route,
    status: lastStatus,
    iterations,
    p50ms: Math.round(percentile(samples, 50)),
    p95ms: Math.round(percentile(samples, 95)),
    maxMs: Math.round(Math.max(...samples)),
    bytes,
  };
}

const seeded = await seed();
const jar = await signIn();

const measurements = [
  await time(jar, "/api/members?limit=50", 20),
  await time(jar, "/api/members?limit=50&search=LOAD-009", 10),
  await time(jar, "/api/attendance?limit=50", 10),
  await time(jar, "/api/dashboard/sidebar-counts", 10),
  await time(jar, "/api/export/members", 3),
];

const countCheck = await (await jar.fetch(`${BASE}/api/members?limit=1`)).json();
const totalVisible = countCheck?.pagination?.total ?? countCheck?.data?.pagination?.total ?? null;

const report = {
  ranAt: new Date().toISOString(),
  seeded,
  totalVisibleAcrossDb: totalVisible,
  measurements,
};
fs.mkdirSync(path.resolve(".security-test"), { recursive: true });
fs.writeFileSync(path.resolve(".security-test/load-results.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

await prisma.$disconnect();
