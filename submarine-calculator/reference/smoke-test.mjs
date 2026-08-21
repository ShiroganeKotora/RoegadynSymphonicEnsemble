import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(here, "..", "..", "js", "submarine-data.js"), "utf8"), context);
const data = context.window.SUBMARINE_DATA;

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(data.parts.length === 40, "Expected 40 submarine parts.");
assert(data.ranks.length === 150, "Expected ranks 1-150.");
assert(data.sectors.filter((sector) => !sector.start).length === 143, "Expected 143 voyage sectors.");
assert(Object.keys(data.breakpoints).length === 143, "Expected a breakpoint for every voyage sector.");

for (const slot of [0, 1, 2, 3]) {
  assert(data.parts.filter((part) => part.Slot === slot).length === 10, `Expected 10 parts in slot ${slot}.`);
}

const rank = data.ranks.find((row) => row.rank === 145);
const slotParts = [0, 1, 2, 3].map((slot) =>
  data.parts.filter((part) => part.Slot === slot && part.Rank <= rank.rank),
);
let validBuilds = 0;
for (const hull of slotParts[0])
  for (const stern of slotParts[1])
    for (const bow of slotParts[2])
      for (const bridge of slotParts[3])
        if (hull.Components + stern.Components + bow.Components + bridge.Components <= rank.Capacity)
          validBuilds += 1;

assert(validBuilds > 0, "Rank 125 should produce valid builds.");
assert(data.sectors.every((sector) => Number.isFinite(sector.x) && Number.isFinite(sector.y)), "Sector coordinates must be numeric.");

console.log(`Smoke test passed: ${validBuilds.toLocaleString()} valid builds at rank 145.`);
