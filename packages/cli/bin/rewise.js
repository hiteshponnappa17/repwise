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
Rewise CLI — local install & setup

Usage:
  npx @rewise/cli              Install and configure locally (default)
  npx @rewise/cli init [dir]   Clone into [dir] (default: ./rewise) and set up
  npx @rewise/cli doctor       Check prerequisites

From a git clone:
  npx @rewise/cli init --here  Set up the current directory (no clone)

Tip: clone into a path without spaces, e.g. ~/rewise-app
  Fork? REWISE_GIT_URL=https://github.com/you/rewise.git npx @rewise/cli

After setup:
  npm run dev
  open http://localhost:3000
`);
}

main().catch((err) => {
  console.error("\n✗ Setup failed:", err.message || err);
  process.exit(1);
});
