import nextjs from "@prisma/composer/nextjs";
import { compute, rawPostgres } from "@prisma/composer-prisma-cloud";

/**
 * The Repwise web service: the existing Next.js app, unchanged in shape.
 *
 * `next build` with `output: "standalone"` is the whole build; the deploy
 * assembles the standalone tree and adds `.next/static` and `public/` itself.
 * `appDir: ".."` because this file lives in `src/`.
 *
 * The database arrives as a dependency (`deps.db`). At runtime Composer exposes
 * it to the service process as a `COMPOSER_*_DB_URL` environment variable,
 * which src/lib/prisma.ts prefers over DATABASE_URL.
 */
export default compute({
  name: "web",
  deps: { db: rawPostgres() },
  build: nextjs({ module: import.meta.url, appDir: ".." }),
});
