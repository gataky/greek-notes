#!/usr/bin/env node
// Runs every tests/test_*.js, one after another, each in its own process, and fails if any of
// them did. A new test file is picked up without being listed anywhere: make test, make sync,
// make verb-forms, make declensions and CI all run this.
//
//   node tests/run.js                 every test
//   node tests/run.js nouns verbs     only test_nouns.js and test_verbs.js
//
// Unlike a chain of commands, it carries on after a failure, so one run shows every broken
// check, then lists them at the end.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const all = fs.readdirSync(__dirname).filter(f => /^test_.*\.js$/.test(f)).sort();
const names = process.argv.slice(2);
const unknown = names.filter(n => !all.includes(`test_${n}.js`));
if (unknown.length) {
  console.error(`No test called ${unknown.join(", ")}. The tests: ${all.map(f => f.slice(5, -3)).join(", ")}`);
  process.exit(2);
}
const files = names.length ? names.map(n => `test_${n}.js`) : all;

const failed = [];
for (const file of files) {
  console.log(`── ${file}`);
  const start = Date.now();
  const run = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: "inherit" });
  const ok = run.status === 0;
  if (!ok) failed.push(file);
  console.log(`${ok ? "✓" : "✗"} ${file} (${((Date.now() - start) / 1000).toFixed(1)}s)\n`);
}

if (failed.length) {
  console.error(`${failed.length} of ${files.length} test files failed: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`All ${files.length} test files passed`);
