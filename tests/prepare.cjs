const fs = require("node:fs"),
  p = require("node:path");
const root = p.resolve(__dirname, "..");
const v = fs.mkdtempSync(p.join(require("node:os").tmpdir(), "live-test-"));
const cfg = p.join(v, ".obsidian"),
  plugins = p.join(cfg, "plugins");
function write(f, x) {
  fs.mkdirSync(p.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof x === "string" ? x : JSON.stringify(x));
}
write(p.join(cfg, "community-plugins.json"), ["sidebar-diary", "probe"]);
write(p.join(v, "2026-9-15 A.md"), "A");
write(p.join(v, "2026-09-15 B.md"), "B");
write(p.join(plugins, "probe", "manifest.json"), {
  id: "probe",
  name: "probe",
  author: "local",
  version: "1.0.0",
  minAppVersion: "1.0.0",
  description: "test",
});
for (const name of ["main.js", "manifest.json", "styles.css"])
  write(
    p.join(plugins, "sidebar-diary", name),
    fs.readFileSync(p.join(root, name), "utf8"),
  );
write(
  p.join(plugins, "probe", "main.js"),
  fs.readFileSync(p.join(__dirname, "probe.js"), "utf8"),
);
console.log(v);

