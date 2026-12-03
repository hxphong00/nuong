-- PostgreSQL. Apply once to an empty database with ON_ERROR_STOP enabled.
-- Production design for dine-in ordering; the local SQLite app owns its own schema.
BEGIN;
CREATE SCHEMA grill;
SET LOCAL search_path = grill, public;

CREATE TABLE branch (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh'
);
CREATE TABLE staff_access (
    branch_id bigint REFERENCES branch NOT NULL,
    subject text NOT NULL, -- stable account id from identity provider
    role text NOT NULL CHECK (role IN ('floor','kitchen','cashier','manager')),
    PRIMARY KEY (branch_id, subject, role)
);
CREATE TABLE dining_table (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    label text NOT NULL,
    qr_digest bytea NOT NULL UNIQUE CHECK (octet_length(qr_digest) = 32),
    enabled boolean NOT NULL DEFAULT true,
    UNIQUE (branch_id, label), UNIQUE (branch_id, id)
);
CREATE TABLE member (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject text NOT NULL UNIQUE,
    enrolled_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE visit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    table_id bigint NOT NULL,
    opened_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','checkout','closed')),
    CHECK ((status = 'closed') = (ended_at IS NOT NULL)),
    CHECK (ended_at >= opened_at),
    FOREIGN KEY (branch_id, table_id) REFERENCES dining_table(branch_id, id),
    UNIQUE (branch_id, id)
);
CREATE UNIQUE INDEX one_active_visit ON visit(table_id) WHERE ended_at IS NULL;
CREATE TABLE pairing_code (
    digest bytea PRIMARY KEY CHECK (octet_length(digest) = 32),
    visit_id bigint NOT NULL REFERENCES visit,
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz
);
CREATE TABLE guest_access (
    token_digest bytea PRIMARY KEY CHECK (octet_length(token_digest) = 32),
    visit_id bigint NOT NULL REFERENCES visit,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);
CREATE INDEX guest_visit ON guest_access(visit_id);

CREATE TABLE station (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    code text NOT NULL,
    queue_name text NOT NULL,
    UNIQUE (branch_id, code), UNIQUE (branch_id, id)
);
CREATE TABLE station_access (
    branch_id bigint NOT NULL,
    station_id bigint NOT NULL,
    subject text NOT NULL,
    principal_type text NOT NULL CHECK (principal_type IN ('kitchen','print_agent')),
    FOREIGN KEY (branch_id, station_id) REFERENCES station(branch_id, id),
    PRIMARY KEY (branch_id, station_id, principal_type, subject)
);
CREATE TABLE dish (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    station_id bigint NOT NULL,
    sku text NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    unit text NOT NULL,
    price_vnd bigint NOT NULL CHECK (price_vnd >= 0),
    available boolean NOT NULL DEFAULT true,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    FOREIGN KEY (branch_id, station_id) REFERENCES station(branch_id, id),
    UNIQUE (branch_id, sku), UNIQUE (branch_id, id)
);
CREATE TABLE buffet_plan (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    code text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    name text NOT NULL,
    price_per_guest_vnd bigint NOT NULL CHECK (price_per_guest_vnd > 0),
    enabled boolean NOT NULL DEFAULT true,
    UNIQUE (branch_id, code, version), UNIQUE (branch_id, id)
);
CREATE TABLE buffet_dish (
    branch_id bigint NOT NULL,
    plan_id bigint NOT NULL,
    dish_id bigint NOT NULL,
    PRIMARY KEY (plan_id, dish_id),
    FOREIGN KEY (branch_id, plan_id) REFERENCES buffet_plan(branch_id, id),
    FOREIGN KEY (branch_id, dish_id) REFERENCES dish(branch_id, id)
);
CREATE TABLE visit_buffet (
    visit_id bigint PRIMARY KEY,
    branch_id bigint NOT NULL,
    plan_id bigint NOT NULL,
    guests integer NOT NULL CHECK (guests BETWEEN 1 AND 99),
    name_snapshot text NOT NULL,
    price_per_guest_vnd bigint NOT NULL CHECK (price_per_guest_vnd > 0),
    FOREIGN KEY (branch_id, visit_id) REFERENCES visit(branch_id, id),
    FOREIGN KEY (branch_id, plan_id) REFERENCES buffet_plan(branch_id, id)
);
CREATE TABLE reservation (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    client_key uuid NOT NULL,
    request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
    guest_name text NOT NULL,
    contact_phone text NOT NULL,
    guests integer NOT NULL CHECK (guests BETWEEN 1 AND 99),
    arrival_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','confirmed','completed','cancelled')),
    visit_id bigint UNIQUE,
    FOREIGN KEY (branch_id, visit_id) REFERENCES visit(branch_id, id),
    CHECK (visit_id IS NULL OR status = 'completed'),
    UNIQUE (branch_id, client_key)
);
CREATE INDEX reservation_queue ON reservation(branch_id, arrival_at)
    WHERE status IN ('pending','confirmed');
CREATE TABLE service_request (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    visit_id bigint NOT NULL REFERENCES visit,
    kind text NOT NULL CHECK (kind IN ('help','bill')),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','closed')),
    requested_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    CHECK ((status = 'pending') = (resolved_at IS NULL))
);
CREATE UNIQUE INDEX pending_request ON service_request(visit_id, kind) WHERE status = 'pending';
CREATE TABLE order_round (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    visit_id bigint NOT NULL,
    client_key uuid NOT NULL,
    request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (branch_id, visit_id) REFERENCES visit(branch_id, id),
    UNIQUE (visit_id, client_key), UNIQUE (branch_id, id)
);
CREATE TABLE ticket (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    order_id bigint NOT NULL,
    station_id bigint NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','cooking','ready','served')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (branch_id, order_id) REFERENCES order_round(branch_id, id),
    FOREIGN KEY (branch_id, station_id) REFERENCES station(branch_id, id),
    UNIQUE (order_id, station_id), UNIQUE (branch_id, id)
);
CREATE INDEX station_worklist ON ticket(station_id, status, id) WHERE status <> 'served';
CREATE TABLE ticket_line (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    ticket_id bigint NOT NULL,
    dish_id bigint NOT NULL,
    dish_name text NOT NULL,
    unit text NOT NULL,
    unit_price_vnd bigint NOT NULL CHECK (unit_price_vnd >= 0),
    qty integer NOT NULL CHECK (qty BETWEEN 1 AND 999),
    note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 250),
    FOREIGN KEY (branch_id, ticket_id) REFERENCES ticket(branch_id, id),
    FOREIGN KEY (branch_id, dish_id) REFERENCES dish(branch_id, id)
);
CREATE INDEX ticket_lines_by_ticket ON ticket_line(ticket_id);
CREATE TABLE print_job (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id bigint NOT NULL REFERENCES ticket,
    copy_no integer NOT NULL DEFAULT 0 CHECK (copy_no >= 0),
    reason text,
    requested_by text,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    state text NOT NULL DEFAULT 'waiting'
        CHECK (state IN ('waiting','leased','dispatching','accepted','done','uncertain','dead')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt timestamptz NOT NULL DEFAULT now(),
    lease_token uuid,
    lease_until timestamptz,
    spool_ref text,
    last_error text,
    UNIQUE (ticket_id, copy_no),
    CHECK (copy_no = 0 OR (reason IS NOT NULL AND btrim(reason) <> ''
                        AND requested_by IS NOT NULL AND btrim(requested_by) <> '')),
    CHECK ((state IN ('leased','dispatching')) = (lease_token IS NOT NULL)),
    CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
    CHECK (state <> 'accepted' OR spool_ref IS NOT NULL)
);
CREATE INDEX pending_print ON print_job(next_attempt, id) WHERE state = 'waiting';

CREATE TABLE reward_offer (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    name text NOT NULL,
    points_cost integer NOT NULL CHECK (points_cost > 0),
    discount_vnd bigint NOT NULL CHECK (discount_vnd > 0),
    min_spend_vnd bigint NOT NULL DEFAULT 0 CHECK (min_spend_vnd >= 0),
    valid_days integer NOT NULL CHECK (valid_days > 0),
    enabled boolean NOT NULL DEFAULT true,
    UNIQUE (branch_id, id)
);
CREATE TABLE voucher (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    code text NOT NULL,
    min_spend_vnd bigint NOT NULL CHECK (min_spend_vnd >= 0),
    discount_vnd bigint NOT NULL CHECK (discount_vnd > 0),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    max_uses integer NOT NULL CHECK (max_uses > 0),
    enabled boolean NOT NULL DEFAULT true,
    owner_member_id bigint REFERENCES member,
    offer_id bigint,
    FOREIGN KEY (branch_id, offer_id) REFERENCES reward_offer(branch_id, id),
    UNIQUE (id, owner_member_id),
    CHECK ((owner_member_id IS NULL) = (offer_id IS NULL)),
    CHECK (offer_id IS NULL OR max_uses = 1),
    CHECK (ends_at > starts_at),
    CHECK (code = upper(btrim(code)) AND code <> ''),
    UNIQUE (branch_id, code), UNIQUE (branch_id, id)
);
CREATE TABLE receipt (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL,
    visit_id bigint NOT NULL UNIQUE,
    member_id bigint REFERENCES member,
    voucher_id bigint,
    paid_at timestamptz NOT NULL DEFAULT now(),
    subtotal_vnd bigint NOT NULL CHECK (subtotal_vnd >= 0),
    discount_vnd bigint NOT NULL CHECK (discount_vnd BETWEEN 0 AND subtotal_vnd),
    total_vnd bigint GENERATED ALWAYS AS (subtotal_vnd - discount_vnd) STORED,
    method text NOT NULL CHECK (method IN ('cash','terminal')),
    cashier_subject text NOT NULL,
    checkout_key uuid NOT NULL,
    request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
    CHECK ((voucher_id IS NULL) = (discount_vnd = 0)),
    FOREIGN KEY (branch_id, visit_id) REFERENCES visit(branch_id, id),
    FOREIGN KEY (branch_id, voucher_id) REFERENCES voucher(branch_id, id),
    UNIQUE (branch_id, checkout_key), UNIQUE (id, member_id)
);
CREATE FUNCTION verify_voucher_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM grill.voucher WHERE id = NEW.voucher_id
               AND owner_member_id IS NOT NULL AND owner_member_id IS DISTINCT FROM NEW.member_id) THEN
        RAISE EXCEPTION 'voucher owner differs from paying member' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER receipt_voucher_owner BEFORE INSERT OR UPDATE ON receipt
    FOR EACH ROW EXECUTE FUNCTION verify_voucher_owner();
CREATE INDEX receipt_voucher ON receipt(voucher_id) WHERE voucher_id IS NOT NULL;
CREATE INDEX receipt_sales ON receipt(branch_id, paid_at);
CREATE TABLE meal_review (
    receipt_id bigint PRIMARY KEY REFERENCES receipt,
    score integer NOT NULL CHECK (score BETWEEN 1 AND 5),
    message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
    submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE point_entry (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    member_id bigint NOT NULL REFERENCES member,
    receipt_id bigint,
    kind text NOT NULL CHECK (kind IN ('earn','redeem','adjust')),
    delta integer NOT NULL CHECK (delta <> 0),
    rule_version text NOT NULL,
    source_key uuid NOT NULL UNIQUE,
    actor text NOT NULL,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    issued_voucher_id bigint UNIQUE,
    FOREIGN KEY (issued_voucher_id, member_id) REFERENCES voucher(id, owner_member_id),
    CHECK ((kind = 'redeem') = (issued_voucher_id IS NOT NULL)),
    CHECK (kind <> 'redeem' OR (receipt_id IS NULL AND delta < 0)),
    CHECK (kind <> 'earn' OR (receipt_id IS NOT NULL AND delta > 0)),
    FOREIGN KEY (receipt_id, member_id) REFERENCES receipt(id, member_id)
);
CREATE UNIQUE INDEX once_per_receipt ON point_entry(receipt_id) WHERE kind = 'earn';
CREATE INDEX member_history ON point_entry(member_id, created_at, id);
CREATE TABLE audit_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id bigint NOT NULL REFERENCES branch,
    actor text NOT NULL,
    action text NOT NULL,
    object_type text NOT NULL,
    object_id bigint NOT NULL,
    correlation_id uuid NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_lookup ON audit_event(branch_id, object_type, object_id, occurred_at);
COMMIT;
