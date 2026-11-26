import { createHash, randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiErrors } from "@/lib/api-handler";
import { parseJsonBody } from "@/lib/security/parse-json-body";
import { sendTransactionalEmail } from "@/lib/email/send";
import { findUserByLoginIdentifier } from "@/lib/auth/provision-owner";

const requestSchema = z.object({
  contactNumber: z.string().min(3),
});

const resetSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
});

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function requestPasswordResetHandler(request: NextRequest) {
  const parsed = await parseJsonBody(request, requestSchema);
  if (!parsed.ok) return parsed.response;

  const user = await findUserByLoginIdentifier(parsed.data.contactNumber);

  // Always return success to avoid user enumeration
  if (!user || !user.isActive) {
    return NextResponse.json({ success: true });
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const resetUrl = `${baseUrl}/reset-password?token=${token}`;

  await sendTransactionalEmail({
    to: user.email ?? (user.contactNumber.includes("@") ? user.contactNumber : undefined),
    subject: "Reset your Repwise password",
    text: `Use this link to reset your password (valid 1 hour): ${resetUrl}`,
  }).catch(() => {});

  // Never gate a reset token on NODE_ENV alone: a development build exposed through a tunnel
  // would hand the token to any unauthenticated caller who knows an account identifier.
  // Opt in explicitly for local testing.
  const exposeDevToken =
    process.env.NODE_ENV === "development" &&
    process.env.EXPOSE_DEV_RESET_TOKEN === "true";

  return NextResponse.json({
    success: true,
    ...(exposeDevToken && { resetUrl }),
  });
}

export async function completePasswordResetHandler(request: NextRequest) {
  const parsed = await parseJsonBody(request, resetSchema);
  if (!parsed.ok) return parsed.response;

  const tokenHash = hashToken(parsed.data.token);
  const row = await prisma.passwordResetToken.findFirst({
    where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
  });
  if (!row) return ApiErrors.validationError("Invalid or expired reset token");

  const bcrypt = await import("bcryptjs");
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  // Burn every outstanding token for this user, not just the one used: an older, still-valid
  // token must not be replayable after the password has already been changed.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: row.userId },
      data: { passwordHash, mustChangePassword: false, lastPasswordChange: new Date() },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: row.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);

  return NextResponse.json({ success: true });
}
