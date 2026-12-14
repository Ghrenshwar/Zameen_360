import { test } from "node:test";
import assert from "node:assert/strict";
import { calibrate, detect } from "../shared/trace";
test("scale from two reference points and bounded cell detection", () => {
  assert.equal(calibrate([10, 10], [30, 10], 40), 2);
  assert.throws(() => calibrate([1, 1], [1, 1], 30));
  const image = new Uint8ClampedArray(40 * 40 * 4);
  for (let y = 3; y < 30; y++)
    for (let x = 5; x < 20; x++)
      image.fill(255, (40 * y + x) * 4, (40 * y + x + 1) * 4);
  assert.deepEqual(detect(image, 40, 40), [{ x: 5, y: 3, w: 15, h: 27 }]);
});
