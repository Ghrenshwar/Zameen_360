import { test } from "node:test";
import assert from "node:assert/strict";
import { factor, measure, price, whatsapp } from "../shared/land";
test("Indian units, pricing and irregular land", () => {
  assert.equal(factor("Gaj"), factor("Square Yard"));
  assert.equal(price(1800, 5000, "Gaj"), 100000000);
  assert.equal(factor("Bigha", 27000), 27000);
  assert.deepEqual(
    measure({
      mode: "Polygon",
      points: [
        [0, 0],
        [3, 0],
        [3, 4],
      ],
    }),
    { area: 6, perimeter: 12 },
  );
  assert.throws(() =>
    measure({
      mode: "Polygon",
      points: [
        [0, 0],
        [3, 4],
        [3, 0],
        [0, 4],
      ],
    }),
  );
  assert.equal(
    new URL(whatsapp("9876543210")).searchParams
      .get("text")
      ?.includes("Zameen360"),
    true,
  );
});
