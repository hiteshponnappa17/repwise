/**
 * Provisions an isolated account for security verification.
 *
 * Everything lives under its own Account + Gym (ids fixed below) so no seeded/customer data is
 * touched. Re-running is idempotent and rotates the test passwords. Credentials are written to
 * `.security-test/credentials.json` (gitignored, mode 0600) and never printed.
 *
 *   npx tsx scripts/security/create-test-fixtures.ts
 */
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

const ACCOUNT_ID = "5ec00000-0000-4000-8000-000000000001";
const GYM_ID = "5ec00000-0000-4000-8000-000000000002";
const ADMIN_CONTACT = "sectest-admin@repwise.invalid";
const STAFF_CONTACT = "sectest-staff@repwise.invalid";

// TEST ONLY: random per run unless explicitly pinned. Never model production credentials on this.
const password =
  process.env.SECURITY_TEST_PASSWORD ?? randomBytes(18).toString("base64url");

async function main() {
  await prisma.account.upsert({
    where: { id: ACCOUNT_ID },
    create: { id: ACCOUNT_ID, name: "ZZ Security Test Account", plan: "FREE" },
    update: { name: "ZZ Security Test Account" },
  });

  await prisma.gym.upsert({
    where: { id: GYM_ID },
    create: { id: GYM_ID, accountId: ACCOUNT_ID, name: "ZZ Security Test Gym" },
    update: { accountId: ACCOUNT_ID, name: "ZZ Security Test Gym" },
  });

  const plans = [
    { id: "sectest-monthly", name: "Security Test Monthly", durationDays: 30, price: 1000 },
    { id: "sectest-quarterly", name: "Security Test Quarterly", durationDays: 90, price: 2700 },
    { id: "sectest-yearly", name: "Security Test Yearly", durationDays: 365, price: 9000 },
  ];
  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { id: plan.id },
      create: {
        ...plan,
        gymId: GYM_ID,
        planType: "GYM",
        isActive: true,
      },
      update: { ...plan, gymId: GYM_ID, planType: "GYM", isActive: true },
    });
  }

  const passwordHash = await hash(password, 12);
  const now = new Date();

  async function upsertUser(
    contactNumber: string,
    name: string,
    role: "ADMIN" | "SUB_ADMIN",
    memberRole: "OWNER" | "STAFF",
  ) {
    const user = await prisma.user.upsert({
      where: { contactNumber },
      create: {
        contactNumber,
        name,
        passwordHash,
        role,
        isActive: true,
        mustChangePassword: false,
        accountId: ACCOUNT_ID,
      },
      update: {
        name,
        passwordHash,
        role,
        isActive: true,
        mustChangePassword: false,
        accountId: ACCOUNT_ID,
        lastPasswordChange: now,
      },
    });
    await prisma.accountMembership.upsert({
      where: { userId_accountId: { userId: user.id, accountId: ACCOUNT_ID } },
      create: { userId: user.id, accountId: ACCOUNT_ID, role: memberRole, isActive: true },
      update: { role: memberRole, isActive: true },
    });
    return user;
  }

  const admin = await upsertUser(ADMIN_CONTACT, "ZZ Security Admin", "ADMIN", "OWNER");
  const staff = await upsertUser(STAFF_CONTACT, "ZZ Security Staff", "SUB_ADMIN", "STAFF");

  const dir = path.resolve(".security-test");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "credentials.json");
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        accountId: ACCOUNT_ID,
        gymId: GYM_ID,
        password,
        admin: { id: admin.id, contactNumber: ADMIN_CONTACT },
        staff: { id: staff.id, contactNumber: STAFF_CONTACT },
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );

  console.log(
    `Security test fixtures ready: account=${ACCOUNT_ID} gym=${GYM_ID} admin=${admin.id} staff=${staff.id}`,
  );
  console.log(`Credentials written to ${file} (not printed).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
