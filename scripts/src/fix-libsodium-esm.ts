/**
 * Workaround for an upstream packaging bug in libsodium-wrappers:
 *   node_modules/libsodium-wrappers/dist/modules-esm/libsodium-wrappers.mjs
 * does `import e from "./libsodium.mjs"` but the file is in a different
 * package (`libsodium`). Node's ESM resolver can't find it.
 *
 * Fix: copy (or symlink) libsodium.mjs into the wrapper's modules-esm dir.
 * Run automatically as a postinstall step from the root package.json.
 *
 * Tracked upstream at https://github.com/jedisct1/libsodium.js/issues/389
 * (and related). Remove this file once the upstream packaging is fixed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function main(): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const src = path.join(
    repoRoot,
    "node_modules",
    "libsodium",
    "dist",
    "modules-esm",
    "libsodium.mjs",
  );
  const dstDir = path.join(
    repoRoot,
    "node_modules",
    "libsodium-wrappers",
    "dist",
    "modules-esm",
  );
  const dst = path.join(dstDir, "libsodium.mjs");

  if (!fs.existsSync(src)) {
    // libsodium not installed yet; nothing to fix.
    return;
  }
  if (!fs.existsSync(dstDir)) {
    return;
  }
  if (fs.existsSync(dst)) {
    // Already fixed.
    return;
  }
  fs.copyFileSync(src, dst);
  console.log("Patched libsodium-wrappers ESM resolution.");
}

main();
