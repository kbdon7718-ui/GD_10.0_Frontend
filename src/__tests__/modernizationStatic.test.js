import fs from "node:fs";
import path from "node:path";

const src = path.resolve(process.cwd(), "src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");

test("loaded runtime CSS mirrors semantic tokens and responsive bounds", () => {
  const css = read("index.css");
  expect(css).toContain("Task 9.4 runtime semantics");
  expect(css).toContain(".role-layout__container--full { max-width: 120rem; }");
  expect(css).toContain("padding: clamp(0.75rem, 1.5vw, 2rem)");
  expect(css).toContain(":focus-visible");
  expect(css).toContain(":where(.role-layout, .app-auth-shell, .app-overlay-surface, .app-overlay-content)");
  expect(css).toContain("var(--success-surface)");
  expect(read("components/Owner/ResizableHistoryModal.jsx")).toContain("history-modal-content app-overlay-surface");
});

test("every active role uses RoleLayout and pre-auth pages use tokens", () => {
  for (const file of [
    "components/Owner/OwnersDashboard.jsx",
    "components/manager/ManagerDashboard.jsx",
    "components/vendor/VendorDashboard.jsx",
    "components/admin/AdminDashboard.jsx",
    "components/ai/AiBotPage.jsx",
  ]) expect(read(file)).toContain("<RoleLayout");

  for (const file of ["components/Owner/Login.jsx"]) {
    const source = read(file);
    expect(source).toContain("bg-muted");
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  }
});

test("component hex exceptions are limited to charts and map API values", () => {
  const allowed = /(PickupMap|DashboardOverview|BusinessReports|chart)\.jsx$/;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
  const violations = walk(path.join(src, "components"))
    .filter((file) => /\.jsx$/.test(file) && !allowed.test(file))
    .filter((file) => /#[0-9a-f]{3,8}\b/i.test(fs.readFileSync(file, "utf8")));
  expect(violations).toEqual([]);
});
