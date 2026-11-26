/**
 * Removes local .env files from the Next.js standalone bundle.
 *
 * `next build` copies every .env* file it finds at the project root into
 * .next/standalone so `next start` keeps working, and Prisma's client loads
 * those files at process start. In a deployed artifact that means a developer's
 * DATABASE_URL (localhost) and locally generated secrets travel with the build
 * and override the platform's environment. Config, secrets and the database URL
 * come from the deploy environment, never from the repository.
 */
import { readdir, rm } from "node:fs/promises";
import path from "node:path";

const dir = path.join(process.cwd(), ".next", "standalone");

try {
  const entries = await readdir(dir);
  const envFiles = entries.filter((name) => name === ".env" || name.startsWith(".env."));
  await Promise.all(envFiles.map((name) => rm(path.join(dir, name), { force: true })));
  console.log(
    envFiles.length
      ? `[standalone] removed ${envFiles.length} env file(s): ${envFiles.join(", ")}`
      : "[standalone] no env files to remove",
  );
} catch (error) {
  if (error?.code === "ENOENT") {
    console.warn("[standalone] .next/standalone not found; nothing to strip");
  } else {
    throw error;
  }
}
