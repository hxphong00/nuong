import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { ZodValidationPipe } from "../../pipes/zod-validation.pipe";
import { orderSchema } from "../../../modules/dining/dto/dining.dto";
import { checkoutSchema } from "../../../modules/staff/dto/staff.dto";
test("order DTO rejects fractional quantities and exposes the invalid field", () => {
  const pipe = new ZodValidationPipe(orderSchema);
  assert.throws(
    () =>
      pipe.transform({
        items: { beef: 1.5 },
        prices: { beef: 89000 },
        key: "request-id",
        note: "",
      }),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.match(JSON.stringify(error.getResponse()), /items.beef/);
      return true;
    },
  );
});
test("checkout DTO requires a nonnegative integer confirmed amount", () => {
  const pipe = new ZodValidationPipe(checkoutSchema);
  for (const expected of [undefined, -1, 1.5, "306000", true])
    assert.throws(() => pipe.transform({ session: "visit", expected }));
  assert.deepEqual(pipe.transform({ session: "visit", expected: 306000 }), {
    session: "visit",
    expected: 306000,
  });
});
