/** Upstream source repository — override with REPWISE_GIT_URL for forks. */
export const DEFAULT_REPO_URL = "https://github.com/fitness360/fitness360.git";

/** Default clone directory (no spaces — avoids npm/Next.js path issues). */
export const DEFAULT_CLONE_DIR = "repwise";

/** package.json `name` for the app root. */
export const APP_PACKAGE_NAME = "repwise";

export function resolveRepoUrl() {
  const fromEnv = process.env.REPWISE_GIT_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  return DEFAULT_REPO_URL;
}

/** Warn when cwd or target path contains spaces (common with Desktop folder names). */
export function warnIfPathHasSpaces(dir) {
  if (!/\s/.test(dir)) return;
  console.warn(`
⚠  Path contains spaces:
   ${dir}

   Many tools (git, npm, Next.js) work more reliably from a path like:
   ~/repwise-app

   To move an existing clone:
   mv "${dir}" ~/repwise-app && cd ~/repwise-app
`);
}
