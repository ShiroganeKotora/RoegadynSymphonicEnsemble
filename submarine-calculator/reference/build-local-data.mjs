import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.dirname(here);
const workspace = path.dirname(project);

const readJson = (name) =>
  JSON.parse(fs.readFileSync(path.join(here, name), "utf8").replace(/^\uFEFF/, ""));

const partRows = readJson("xivapi-parts.json").rows
  .filter((row) => row.row_id > 0)
  .map((row) => ({ id: row.row_id, ...row.fields }));

const rankRows = readJson("xivapi-ranks.json").rows
  .filter((row) => row.row_id > 0)
  .map((row) => ({ rank: row.row_id, ...row.fields }));

const sectorRows = readJson("xivapi-sectors-en.json").rows
  .filter((row) => row.fields?.Map?.value > 0 && row.row_id <= 149)
  .map((row) => ({
    id: row.row_id,
    mapId: row.fields.Map.value,
    mapName: row.fields.Map.fields?.Name || `Map ${row.fields.Map.value}`,
    destination: row.fields.Destination,
    location: row.fields.Location || "",
    rank: row.fields.RankReq,
    fuel: row.fields.CeruleumTankReq,
    exp: row.fields.ExpReward,
    start: row.fields.StartingPoint,
    surveyDistance: row.fields.SurveyDistance || 0,
    surveyDuration: row.fields.SurveyDurationmin || 0,
    x: row.fields.X,
    y: row.fields.Y,
    z: row.fields.Z || 0,
  }));

const sectorSource = fs.readFileSync(
  path.join(
    here,
    "AutoRetainer",
    "AutoRetainer",
    "Modules",
    "Voyage",
    "VoyageCalculator",
    "Sectors.cs",
  ),
  "utf8",
);

const breakpoints = {};
for (const match of sectorSource.matchAll(
  /\{\s*0*(\d+),\s*new Breakpoint\(\s*0*(\d+),\s*0*(\d+),\s*0*(\d+),\s*0*(\d+),\s*0*(\d+)\s*\)\s*\}/g,
)) {
  breakpoints[Number(match[1])] = {
    surveillanceMid: Number(match[2]),
    surveillanceHigh: Number(match[3]),
    retrievalNormal: Number(match[4]),
    retrievalOptimal: Number(match[5]),
    favor: Number(match[6]),
  };
}

const data = {
  generatedAt: new Date().toISOString(),
  xivapiVersion: readJson("xivapi-parts.json").version,
  parts: partRows,
  ranks: rankRows,
  sectors: sectorRows,
  breakpoints,
};

const output = `/* Generated from FFXIV game sheets via XIVAPI and AutoRetainer breakpoint data. */\nwindow.SUBMARINE_DATA = ${JSON.stringify(data)};\n`;
fs.writeFileSync(path.join(workspace, "js", "submarine-data.js"), output, "utf8");

console.log(
  `Generated ${partRows.length} parts, ${rankRows.length} ranks, ${sectorRows.length} sectors, ${Object.keys(breakpoints).length} breakpoints.`,
);
