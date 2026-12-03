import { BadRequestException, Injectable } from "@nestjs/common";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { DiningService } from "../../dining/services/dining.service";
import { OperationsService } from "../../operations/services/operations.service";
import type { Role } from "../../roles/types/staff.types";
import { CheckoutDto, QuoteDto } from "../dto/staff.dto";
import { guestUrl } from "../../../common/utils/guest-url.util";

@Injectable()
export class StaffService {
  constructor(
    private readonly dining: DiningService,
    private readonly operations: OperationsService,
    private readonly unitOfWork: UnitOfWork,
  ) {}
  dashboard(role: Role = "manager") {
    return {
      guest_url: guestUrl(),
      tables: role === "kitchen" ? [] : this.dining.tables().map((table) =>
        role === "cashier" ? { ...table, token: null, pin: null } : table),
      tickets: this.dining.tickets(),
      menu: this.dining.products(),
      report: role === "manager" ? this.operations.report() : null,
    };
  }
  balance(member: string) {
    return this.operations.memberBalance(member);
  }
  quote(dto: QuoteDto) {
    return this.unitOfWork.transaction(() =>
      this.unitOfWork.preview(() =>
        this.operations.checkout(dto.session, dto.member, dto.voucher),
      ),
    );
  }
  checkout(dto: CheckoutDto) {
    return this.unitOfWork.transaction(() => {
      const receipt = this.operations.checkout(
        dto.session,
        dto.member,
        dto.voucher,
      );
      if (receipt.total !== dto.expected)
        throw new BadRequestException(
          "Tiền bàn vừa thay đổi. Hãy xem lại số tiền cần thu.",
        );
      return receipt;
    });
  }
}
