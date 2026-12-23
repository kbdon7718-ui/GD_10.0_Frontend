import { readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const componentsRoot = join(process.cwd(), "src", "components");
const businessRoots = ["Owner", "manager", "vendor", "admin", "ai"];
const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return sourceExtensions.has(extname(entry.name)) ? [path] : [];
  });
}

const businessFiles = businessRoots.flatMap((root) => sourceFiles(join(componentsRoot, root)));
const transitiveBackendHelpers = [join(process.cwd(), "src", "utils", "ai", "geminiClient.js")];

const prohibited = [
  ["direct fetch", /\bfetch\s*\(/],
  ["Axios", /(?:\baxios\b|from\s+["'][^"']*axios)/i],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["base URL access", /\bgetApiBaseUrl\b|apiBaseUrl/],
  ["direct apiClient import", /from\s+["'][^"']*utils\/apiClient/],
  ["manual authorization", /Authorization\s*:|Bearer\s+\$?\{/i],
  ["literal backend path", /["'`]\/api\//],
  ["absolute API URL", /https?:\/\/(?!maps\.googleapis\.com\/)[^\s"'`]+\/api\//i],
  ["unauthenticated EventSource", /\bEventSource\s*\(/],
];

describe("business component API boundaries", () => {
  it("keeps backend traffic behind domain wrappers and bearer-aware apiClient", () => {
    const violations = [...businessFiles, ...transitiveBackendHelpers].flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return prohibited
        .filter(([, pattern]) => pattern.test(source))
        .map(([label]) => `${relative(componentsRoot, file)}: ${label}`);
    });
    expect(violations, violations.join("\n")).toEqual([]);
  });
});
