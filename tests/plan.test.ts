import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  generate,
  rectangle,
  validate,
  access,
  bookable,
  make,
  numberFor,
  contains,
} from "../shared/planning";
import { simple } from "../shared/land";
test("boundary drawing and concave containment", () => {
  assert.equal(
    simple([
      [0, 0],
      [0, 10],
      [0, 0],
    ]),
    false,
  );
  assert.equal(
    contains(
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [50, 20],
        [0, 100],
      ],
      rectangle(90, 70, 5, 5),
    ),
    false,
  );
});
test("alternatives honor unit count, access, collision and boundary constraints", () => {
  const p = rectangle(360, 360);
  const choices = generate(p, defaults);
  assert.ok(choices.length >= 3);
  for (const plan of choices) {
    validate(p, plan.items);
    assert.equal(plan.items.filter(bookable).length, 28);
    assert.ok(plan.items.filter(bookable).every((s) => access(s, plan.items)));
  }
  assert.throws(() => generate(rectangle(40, 40), defaults));
  assert.throws(() =>
    generate(p, { ...defaults, rows: [{ ...defaults.rows[0], front: 60 }] }),
  );
});
test("editing, overlap, rotation and numbering", () => {
  const p = rectangle(60, 80),
    a = make("Plot", "P-001", 10, 10, 20, 20);
  assert.throws(() => validate(p, [a, make("Shop", "S-001", 15, 20, 30, 30)]));
  validate(p, [{ ...a, angle: 45 }]);
  assert.equal(numberFor("Plot", ["P-001", "P-002"]), "P-003");
});
test("surplus mode fits extra rows without removing requested inventory", () => {
  const p = rectangle(360, 360);
  const extra = generate(p, { ...defaults, fill: true });
  assert.ok(extra[0].items.filter(bookable).length > 28);
  assert.ok(new Set(extra.map((plan) => plan.stats.saleable)).size > 1);
  for (const plan of extra) validate(p, plan.items);
});
