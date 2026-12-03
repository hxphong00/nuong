import assert from "node:assert/strict";
import { test } from "node:test";
import { ZodValidationPipe } from "../../../../common/pipes/zod-validation.pipe";
import { checkoutSchema } from "../../dto/staff.dto";
test("checkout DTO requires a nonnegative integer confirmed amount", () => {
  const pipe = new ZodValidationPipe(checkoutSchema);
  for (const expected of [undefined, -1, 1.5, "306000", true])
    assert.throws(() => pipe.transform({ session: "visit", expected }));
  assert.deepEqual(pipe.transform({ session: "visit", expected: 306000 }), {
    session: "visit",
    expected: 306000,
  });
});
