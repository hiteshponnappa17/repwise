/**
 * Deletes the security-verification fixtures created by create-test-fixtures.ts.
 *
 * Reads the ids from `.security-test/credentials.json`, so it always targets the
 * account that actually exists (ids change whenever the fixtures are recreated).
 * Order matters: Member -> Gym and Membership -> Plan are RESTRICT.
 *
 *   npx tsx scripts/security/remove-test-fixtures.ts
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const credentialsFile = path.resolve(".security-test/credentials.json");

async function main() {
  if (!fs.existsSync(credentialsFile)) {
    console.log("No fixtures to remove (credentials.json missing).");
    return;
  }
  const { accountId, gymId, admin, staff } = JSON.parse(
    fs.readFileSync(credentialsFile, "utf8"),
  );
  const userIds: string[] = [admin.id, staff.id];

  await prisma.$transaction(async (tx) => {
    await tx.attendanceUpload.deleteMany({ where: { uploadedById: { in: userIds } } });
    await tx.bill.deleteMany({ where: { generatedById: { in: userIds } } });
    await tx.expense.deleteMany({ where: { recordedById: { in: userIds } } });
    await tx.payment.deleteMany({ where: { receivedById: { in: userIds } } });
    await tx.reminderLog.deleteMany({ where: { sentBy: { in: userIds } } });
    await tx.salary.deleteMany({
      where: { OR: [{ paidById: { in: userIds } }, { employeeId: { in: userIds } }] },
    });
    const members = await tx.member.deleteMany({ where: { gymId } });
    const plans = await tx.plan.deleteMany({ where: { gymId } });
    const logs = await tx.auditLog.deleteMany({
      where: { OR: [{ gymId }, { userId: { in: userIds } }] },
    });
    await tx.accountMembership.deleteMany({ where: { accountId } });
    await tx.user.deleteMany({ where: { id: { in: userIds } } });
    await tx.gym.deleteMany({ where: { id: gymId } });
    await tx.account.deleteMany({ where: { id: accountId } });
    console.log(
      `Removed fixtures: members=${members.count} plans=${plans.count} auditLogs=${logs.count}`,
    );
  });

  fs.rmSync(credentialsFile, { force: true });
  console.log("Fixtures removed and credentials.json deleted.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
