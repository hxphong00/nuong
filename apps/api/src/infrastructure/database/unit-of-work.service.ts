import { Injectable } from "@nestjs/common";
import { DatabaseService } from "./database.service";

/** Coordinates transactions shared by repositories in a single use case. */
@Injectable()
export class UnitOfWork {
  constructor(private readonly database: DatabaseService) {}
  get isTransaction() {
    return this.database.connection.isTransaction;
  }
  transaction<T>(work: () => T): T {
    return this.database.transaction(work);
  }
  preview<T>(work: () => T): T {
    return this.database.preview(work);
  }
}
