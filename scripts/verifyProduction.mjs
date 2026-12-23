import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = join(packageRoot, "src");
const buildRoot = join(packageRoot, "build");
const textExtensions = new Set([
  ".css", ".html", ".js", ".jsx", ".json", ".map", ".svg", ".ts", ".tsx", ".txt", ".xml",
]);
const secretNamePatterns = [
  /SUPABASE[_-]?SERVICE[_-]?ROLE/i,
  /\bDATABASE_URL\b/i,
  /\bGEMINI_API_KEY\b/i,
  /\bVAPID_PRIVATE_KEY\b/i,
  /\bCUSTOMER_SUPABASE_KEY\b/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
];
const sentinelValues = [
  "build-secret-sentinel-service-role-11-5",
  "build-secret-sentinel-database-11-5",
  "build-secret-sentinel-private-key-11-5",
];

function textFiles(root) {
  const files = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) files.push(...textFiles(path));
    else if (textExtensions.has(extname(path).toLowerCase())) files.push(path);
  }
  return files;
}

function scan(root, patterns) {
  const files = textFiles(root);
  const findings = [];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      if (pattern.test(content)) findings.push(`${file}: ${pattern}`);
    }
  }
  return { files, findings };
}
const sourceScan = scan(sourceRoot, secretNamePatterns);
if (sourceScan.findings.length > 0) {
  throw new Error(`Frontend source secret-name scan failed:\n${sourceScan.findings.join("\n")}`);
}

const viteCli = join(packageRoot, "node_modules", "vite", "bin", "vite.js");
const build = spawnSync(process.execPath, [viteCli, "build"], {
  cwd: packageRoot,
  env: {
    ...process.env,
    SUPABASE_SERVICE_ROLE_KEY: sentinelValues[0],
    REACT_APP_SUPABASE_SERVICE_ROLE_KEY: sentinelValues[0],
    CUSTOMER_BACKEND_PRIVATE_KEY: sentinelValues[2],
    VITE_SUPABASE_SERVICE_ROLE_KEY: sentinelValues[0],
    VITE_DATABASE_URL: sentinelValues[1],
    VITE_VAPID_PRIVATE_KEY: sentinelValues[2],
  },
  encoding: "utf8",
});
process.stdout.write(build.stdout || "");
process.stderr.write(build.stderr || "");
if (build.status !== 0) {
  throw new Error(`vite build failed with exit code ${build.status}`);
}

const sentinelPatterns = sentinelValues.map(
  (value) => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
);
const artifactScan = scan(buildRoot, [...secretNamePatterns, ...sentinelPatterns]);
if (artifactScan.findings.length > 0) {
  throw new Error(`Built artifact secret scan failed:\n${artifactScan.findings.join("\n")}`);
}

console.log(
  `Production verification passed: ${sourceScan.files.length} source files and ` +
    `${artifactScan.files.length} built files scanned; no server-only names or sentinel values found.`
);