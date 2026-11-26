import { definePrismaConfig } from "@prisma/cli-engine";
import { defineConfig as composer } from "@prisma/composer/config";
import { nextjsBuild } from "@prisma/composer/nextjs/control";
import { prismaCloud, prismaState } from "@prisma/composer-prisma-cloud/control";

/**
 * The deploy config the Prisma CLI reads (`prisma dev`, `prisma deploy`).
 * App code never imports this file.
 *
 * `definePrismaConfig` comes from `@prisma/cli-engine` rather than `prisma/config`
 * because this project deliberately keeps Prisma 6 as its CLI and ORM: 6.19's
 * `defineConfig` rebuilds the object from a fixed key list and silently drops the
 * `composer` section, and installing Prisma 8 would replace the CLI that runs
 * `postinstall`'s `prisma generate` for the app's `prisma-client-js` generator.
 * `definePrismaConfig` is a generic wrapper that records the version marker the
 * Prisma 8 CLI requires while preserving every key it is given, so the same file
 * stays valid for both. Keep `@prisma/cli-engine` pinned alongside
 * `@prisma/composer` (see package.json).
 */
export default definePrismaConfig({
  composer: composer({
    entry: "./module.ts",
    // The region is fixed when the first deploy creates the project; it cannot be
    // changed later. ap-southeast-1 (Singapore) is the closest to this app's users.
    extensions: [prismaCloud({ region: "ap-southeast-1" }), nextjsBuild()],
    state: prismaState(),
  }),
});
