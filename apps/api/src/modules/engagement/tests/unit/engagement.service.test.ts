import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import type { EngagementRepository } from "../../repositories/engagement.repository";
import { EngagementService } from "../../services/engagement.service";

test("replay after the arrival time returns the original booking without writing a new one", () => {
  const data = {
    key: "booking-request-0123",
    name: "An",
    phone: "0901234567",
    guests: 2,
    arrival: "2020-01-01T10:00:00+07:00",
  };
  const addReservation = mock.fn();
  const repo = {
    reservationByKey: () => ({ ...data, id: "old", status: "completed" }),
    addReservation,
  };
  const service = new EngagementService(
    repo as unknown as EngagementRepository,
    { transaction: (work: () => unknown) => work() } as UnitOfWork,
  );
  assert.deepEqual(service.reserve(data), { id: "old", status: "completed" });
  assert.throws(
    () => service.reserve({ ...data, guests: 3 }),
    /dùng cho lần đặt khác/,
  );
  assert.equal(addReservation.mock.callCount(), 0);
});

test("missing or expired session cannot issue a service request", () => {
  const addPendingRequest = mock.fn();
  const service = new EngagementService(
    {
      openSessionId: () => undefined,
      addPendingRequest,
    } as unknown as EngagementRepository,
    { transaction: (work: () => unknown) => work() } as UnitOfWork,
  );
  assert.throws(
    () => service.request("closed", { kind: "bill" }),
    /Phiên bàn đã đóng/,
  );
  assert.equal(addPendingRequest.mock.callCount(), 0);
});
