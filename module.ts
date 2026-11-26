import { module } from "@prisma/composer";
import { rawPostgres } from "@prisma/composer-prisma-cloud";

import webService from "./src/service.ts";

/**
 * The Repwise app as a Prisma Composer module.
 *
 * One Next.js service and one Prisma Postgres database, provisioned together and
 * wired together: `deploy` creates both and hands the service the database
 * connection, so no connection string lives in the repo or in a project
 * variable. See docs/PRISMA_COMPUTE_DEPLOY.md.
 *
 * `rawPostgres()`, not `postgres()`, because the app keeps its own Prisma ORM 6
 * client and schema; Composer only supplies the connection. That means the
 * deploy does not run migrations for this database — prisma/migrations is
 * applied with `prisma migrate deploy` as described in the runbook.
 */
export default module("repwise", ({ provision }) => {
  const db = provision(rawPostgres({ name: "database" }));
  provision(webService, { deps: { db } });
});
