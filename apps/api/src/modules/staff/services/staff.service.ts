import { BadRequestException, Injectable } from "@nestjs/common";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { DiningService } from "../../dining/services/dining.service";
import { OperationsService } from "../../operations/services/operations.service";
import { CheckoutDto, QuoteDto } from "../dto/staff.dto";

@Injectable()
export class StaffService {
  constructor(
    private readonly dining: DiningService,
    private readonly operations: OperationsService,
    private readonly unitOfWork: UnitOfWork,
  ) {}
  dashboard() {
    return {
      tables: this.dining.tables(),
      tickets: this.dining.tickets(),
      menu: this.dining.products(),
      report: this.operations.report(),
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
