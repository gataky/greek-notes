// Writes a generated data file, or with --check (make check-data, CI) only compares what it
// would write with the committed copy, and fails if they differ. The build scripts that write
// committed files go through this, so CI notices one that wasn't rebuilt.

const fs = require("fs");
const path = require("path");

const CHECK = process.argv.includes("--check");

// file: the output path; text: its new contents; rebuild: the command that rebuilds it.
// Returns true when the file was written (false in check mode).
function writeOutput(file, text, rebuild) {
  const name = path.relative(process.cwd(), file);
  if (!CHECK) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return true;
  }
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (old === text) {
    console.log(`✓ ${name} is up to date`);
  } else {
    const a = (old || "").split("\n"), b = text.split("\n");
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    console.error(`✗ ${name} is out of date (first difference at line ${i + 1}): run ${rebuild} and commit it`);
    process.exitCode = 1;
  }
  return false;
}

module.exports = { CHECK, writeOutput };
