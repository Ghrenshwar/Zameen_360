import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { workbook } from "../src/reports";
import { parseSearch } from "../shared/search";
test("spreadsheet values and hostile-looking text stay typed as data", () => {
  const sheets = unzipSync(
    workbook({ Inventory: [["A&B", 99, "=1+1"]], Plots: [[1]] }),
  );
  const xml = strFromU8(sheets["xl/worksheets/sheet1.xml"]);
  assert.match(xml, /A&amp;B/);
  assert.match(xml, /<v>99<\/v>/);
  assert.ok(!xml.includes("<f>"));
  assert.ok(sheets["xl/worksheets/sheet2.xml"]);
});
test("English, Hinglish and Hindi property extraction", () => {
  assert.deepEqual(
    parseSearch("Muzaffarnagar mein 150 Gaj ka residential plot 10 lakh tak."),
    {
      q: "muzaffarnagar",
      category: "Residential Plot",
      minArea: "150",
      unit: "Gaj",
      maxPrice: "1000000",
    },
  );
  assert.equal(parseSearch("Find agricultural land near Meerut.").q, "meerut");
  assert.equal(
    parseSearch("मेरठ में १५० गज का प्लॉट १० लाख तक").maxPrice,
    "1000000",
  );
  assert.equal(
    parseSearch("Find an East-facing plot with 30 feet front.").front,
    "30",
  );
});
