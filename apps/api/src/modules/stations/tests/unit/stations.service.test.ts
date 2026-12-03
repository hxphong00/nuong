import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import type { StationsRepository } from "../../repositories/stations.repository";
import { StationsService } from "../../services/stations.service";

test("existing station tickets keep their original routing on retry", () => {
  const addTicket = mock.fn();
  const tickets = [{ id: "original", station_id: "grill" }];
  const repo = { hasOrder: () => true, orderTickets: () => tickets, addTicket };
  const service = new StationsService(
    repo as unknown as StationsRepository,
    { transaction: (work: () => unknown) => work() } as UnitOfWork,
  );
  assert.equal(service.routeOrder("order"), tickets);
  assert.equal(addTicket.mock.callCount(), 0);
});
test("station progression compares against the expected predecessor", () => {
  const advanceTicket = mock.fn(() => true);
  const service = new StationsService(
    { advanceTicket } as unknown as StationsRepository,
    {} as UnitOfWork,
  );
  service.advanceStationTicket("ticket", "served");
  assert.deepEqual(advanceTicket.mock.calls[0].arguments, [
    "ticket",
    "ready",
    "served",
  ]);
  assert.throws(
    () => service.advanceStationTicket("ticket", "unknown"),
    /Trạng thái/,
  );
  assert.equal(advanceTicket.mock.callCount(), 1);
});
