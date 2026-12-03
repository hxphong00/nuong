import { DatabaseService } from "../../../../infrastructure/database/database.service";

export function meal(db: DatabaseService, id: string, price = 150000, qty = 2) {
  db.transaction(() => {
    db.run("INSERT INTO dining_tables VALUES(?)", id);
    db.run("INSERT INTO sessions VALUES(?,?,'open',?)", id, id, "qr-" + id);
    db.run(
      "INSERT INTO orders VALUES(?,?,'served',CURRENT_TIMESTAMP,'key','fingerprint','')",
      id,
      id,
    );
    db.run(
      "INSERT INTO order_items VALUES(?, 'beef', 'Bò', ?, ?)",
      id,
      price,
      qty,
    );
  });
}
