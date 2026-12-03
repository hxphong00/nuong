
    CREATE TABLE IF NOT EXISTS dining_tables(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,name TEXT,category TEXT,description TEXT,
      price INTEGER CHECK(price>=0), available INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, table_id TEXT REFERENCES dining_tables,
      status TEXT CHECK(status IN ('open','closed')), token TEXT UNIQUE NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_open ON sessions(table_id) WHERE status='open';
    CREATE TABLE IF NOT EXISTS join_attempts(table_id TEXT PRIMARY KEY REFERENCES dining_tables,window INTEGER,attempts INTEGER);
    CREATE TABLE IF NOT EXISTS buffet_sessions(session_id TEXT PRIMARY KEY REFERENCES sessions,guests INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,session_id TEXT REFERENCES sessions,
      status TEXT,created_at TEXT, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL, note TEXT,
      UNIQUE(session_id, request_id));
    CREATE TABLE IF NOT EXISTS order_items(order_id TEXT REFERENCES orders,product_id TEXT NOT NULL,
      name TEXT,price INTEGER,qty INTEGER CHECK(qty>0),PRIMARY KEY(order_id,product_id));
    CREATE TABLE IF NOT EXISTS jobs(order_id TEXT PRIMARY KEY REFERENCES orders,state TEXT DEFAULT 'pending',
      detail TEXT DEFAULT '');
    

        CREATE TABLE IF NOT EXISTS vouchers (
            code TEXT PRIMARY KEY,
            discount INTEGER NOT NULL CHECK (discount > 0),
            minimum INTEGER NOT NULL CHECK (minimum >= 0),
            max_uses INTEGER NOT NULL CHECK (max_uses > 0),
            active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
        );
        CREATE TABLE IF NOT EXISTS members (
            code TEXT PRIMARY KEY,
            joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS point_redemptions (
            request_key TEXT PRIMARY KEY,
            member TEXT NOT NULL REFERENCES members(code),
            voucher TEXT NOT NULL UNIQUE REFERENCES vouchers(code),
            points_spent INTEGER NOT NULL CHECK (points_spent > 0),
            issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS redemptions_member ON point_redemptions(member);
        CREATE TABLE IF NOT EXISTS receipts (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL UNIQUE REFERENCES sessions(id),
            subtotal INTEGER NOT NULL CHECK (subtotal > 0),
            discount INTEGER NOT NULL CHECK (discount BETWEEN 0 AND subtotal),
            total INTEGER NOT NULL CHECK (total = subtotal - discount),
            member TEXT REFERENCES members(code),
            voucher TEXT REFERENCES vouchers(code),
            points_earned INTEGER NOT NULL CHECK (points_earned >= 0),
            paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            method TEXT NOT NULL DEFAULT 'cash' CHECK (method = 'cash')
        );
        CREATE INDEX IF NOT EXISTS receipts_voucher ON receipts(voucher);
        CREATE INDEX IF NOT EXISTS receipts_member ON receipts(member);
        CREATE TABLE IF NOT EXISTS receipt_items (
            receipt_id TEXT NOT NULL REFERENCES receipts(id),
            product_id TEXT NOT NULL,
            name TEXT NOT NULL,
            price INTEGER NOT NULL CHECK (price >= 0),
            qty INTEGER NOT NULL CHECK (qty > 0),
            PRIMARY KEY(receipt_id, product_id, name, price)
        );
        INSERT INTO vouchers (code, discount, minimum, max_uses)
        VALUES ('NUONG50', 50000, 300000, 100) ON CONFLICT(code) DO NOTHING;
    

        CREATE TABLE IF NOT EXISTS reservations(
            id TEXT PRIMARY KEY, request_key TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL, phone TEXT NOT NULL, arrival TEXT NOT NULL,
            guests INTEGER NOT NULL CHECK(guests > 0),
            status TEXT NOT NULL CHECK(status IN ('pending','confirmed','completed','cancelled'))
        );
        CREATE INDEX IF NOT EXISTS reservations_queue ON reservations(status,arrival);
        CREATE TABLE IF NOT EXISTS meal_reviews(
            receipt_id TEXT PRIMARY KEY REFERENCES receipts(id),
            stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
            comment TEXT NOT NULL CHECK(length(comment)<=500),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS service_requests(
            id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id),
            kind TEXT NOT NULL CHECK(kind IN ('help','bill')),
            status TEXT NOT NULL CHECK(status IN ('pending','done','closed')),
            created_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS one_pending_request
        ON service_requests(session_id,kind) WHERE status='pending';
        CREATE TRIGGER IF NOT EXISTS end_session_requests AFTER UPDATE OF status ON sessions
        WHEN NEW.status = 'closed' BEGIN
            UPDATE service_requests SET status='closed'
            WHERE session_id=NEW.id AND status='pending';
        END;
    

        CREATE TABLE IF NOT EXISTS shifts (
            id TEXT PRIMARY KEY,
            opened_by TEXT NOT NULL,
            opened_at TEXT NOT NULL,
            opening_cash INTEGER NOT NULL CHECK(opening_cash >= 0),
            status TEXT NOT NULL CHECK(status IN ('open', 'closed')),
            closed_by TEXT,
            closed_at TEXT,
            actual_cash INTEGER,
            expected_cash INTEGER,
            variance INTEGER,
            variance_note TEXT DEFAULT ''
        );
        CREATE UNIQUE INDEX IF NOT EXISTS one_open_shift
            ON shifts(status) WHERE status = 'open';
        CREATE TABLE IF NOT EXISTS cash_movements (
            id TEXT PRIMARY KEY,
            shift_id TEXT NOT NULL REFERENCES shifts(id),
            kind TEXT NOT NULL CHECK(kind IN ('in', 'out')),
            amount INTEGER NOT NULL CHECK(amount > 0),
            reason TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS refunds (
            id TEXT PRIMARY KEY,
            receipt_id TEXT NOT NULL REFERENCES receipts(id),
            shift_id TEXT REFERENCES shifts(id),
            amount INTEGER NOT NULL CHECK(amount > 0),
            reason TEXT NOT NULL,
            requested_by TEXT NOT NULL,
            approved_by TEXT NOT NULL,
            request_id TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL
        );
    
CREATE TABLE IF NOT EXISTS shift_receipt_bounds(shift_id TEXT PRIMARY KEY REFERENCES shifts(id), opening_rowid INTEGER NOT NULL, closing_rowid INTEGER);
