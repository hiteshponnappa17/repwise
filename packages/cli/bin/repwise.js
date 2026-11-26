#!/usr/bin/env node
import { runDoctor } from "../lib/doctor.mjs";
import { runInit } from "../lib/init.mjs";

const [, , command = "init", ...args] = process.argv;

async function main() {
  switch (command) {
    case "init":
    case "install":
      await runInit(args);
      break;
    case "doctor":
      await runDoctor();
      break;
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    default:
      console.error(`Unknown command: ${command}\n`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
Repwise CLI — local install & setup

Usage:
  npx @repwise/cli              Install and configure locally (default)
  npx @repwise/cli init [dir]   Clone into [dir] (default: ./repwise) and set up
  npx @repwise/cli doctor       Check prerequisites

From a git clone:
  npx @repwise/cli init --here  Set up the current directory (no clone)

Tip: clone into a path without spaces, e.g. ~/repwise-app
  Fork? REPWISE_GIT_URL=https://github.com/you/repwise.git npx @repwise/cli

After setup:
  npm run dev
  open http://localhost:3000
`);
}

main().catch((err) => {
  console.error("\n✗ Setup failed:", err.message || err);
  process.exit(1);
});
