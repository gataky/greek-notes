// Every text size and corner on the site comes from the scale in docs/stylesheets/theme.css
// (--text-*, --radius-*), so the pages can't drift apart again. Sizes in em, relative to the
// text around them, are fine.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const DIRS = ["docs/stylesheets", "docs/apps", "docs/javascripts", "overrides"];

const files = DIRS.flatMap(dir => fs.readdirSync(path.join(ROOT, dir), { recursive: true })
  .filter(name => /\.(css|html|js)$/.test(name)).map(name => path.join(dir, name)));
const theme = fs.readFileSync(path.join(ROOT, "docs/stylesheets/theme.css"), "utf8");
const TOKENS = new Set([...theme.matchAll(/^\s*(--(?:text|radius)-\w+):/gm)].map(m => m[1]));

const token = kind => value => (value.match(new RegExp(`^var\\((--${kind}-\\w+)\\)$`)) || [])[1];
const relative = value => value === "inherit" || /^[\d.]+em$/.test(value);
const sizeOK = value => relative(value) || TOKENS.has(token("text")(value));
const cornerOK = value => value.split(/\s+/).every(v => v === "0" || TOKENS.has(token("radius")(v)));

const failures = [];
let checked = 0;
for (const file of files) {
  // Comments blanked, keeping the line numbers
  const text = fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, " "));
  text.split("\n").forEach((line, i) => {
    const report = (what, value, ok) => {
      checked++;
      if (!ok) failures.push(`${file}:${i + 1}: ${what} ${value}`);
    };
    for (const [, value] of line.matchAll(/(?<![-\w])font-size\s*:\s*([^;}"'`]+)/g)) report("font-size", value.trim(), sizeOK(value.trim()));
    for (const [, value] of line.matchAll(/(?<![-\w])border(?:-\w+)*-radius\s*:\s*([^;}"'`]+)/g)) report("border-radius", value.trim(), cornerOK(value.trim()));
    // font: [weight] size[/line-height] family
    for (const [, value] of line.matchAll(/(?<![-\w])font\s*:\s*((?:\d+ )?(?:var\(|clamp\(|[\d.]+(?:px|r?em)|inherit)[^;}"'`]*)/g)) {
      const size = value.trim().replace(/^\d+ /, "").match(/^(?:\w+\([^)]*\)|[^\s/]+)/)[0];
      report("font", value.trim(), sizeOK(size));
    }
  });
}
if (TOKENS.size < 2 || !checked) failures.push("found no sizes to check: has theme.css moved?");

for (const f of failures) console.error("✗ " + f);
if (failures.length) {
  console.error(`\nUse one of theme.css's: ${[...TOKENS].join(", ")}`);
  process.exit(1);
}
console.log(`sizes OK: ${checked} text sizes and corners, ${TOKENS.size} values`);
