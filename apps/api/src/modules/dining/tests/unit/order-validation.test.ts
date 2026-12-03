import assert from "node:assert/strict";
import { test } from "node:test";
import { ZodValidationPipe } from "../../../../common/pipes/zod-validation.pipe";
import { BadRequestException } from "@nestjs/common";
import { orderSchema } from "../../dto/dining.dto";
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
