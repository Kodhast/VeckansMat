-- Product numbers and prices from Coop for the shopping list (#266). See
-- docs/beslut/0032-varor-hos-coop.md.

-- The store that delivers to the household's postcode, as Coop answered: one row, or none until a
-- postcode is written in. It lives only here, never in the repo.
CREATE TABLE coop_store (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	postcode TEXT NOT NULL,
	store_id TEXT NOT NULL,
	store_name TEXT NOT NULL,
	-- The visitor's cart cookies, as JSON [{"name", "value"}], which make coop.se show this store.
	session TEXT NOT NULL,
	-- Coop's departments, as JSON [{"path", "name"}], for Claude to choose among.
	departments TEXT NOT NULL,
	-- When Coop was asked, since a cart does not live forever and departments change.
	found_at TEXT NOT NULL
);

-- A department's page that has been read, or tried.
CREATE TABLE coop_department (
	path TEXT PRIMARY KEY,
	-- The last read that worked, and the last try, so one that fails is not tried again at once.
	read_at TEXT,
	tried_at TEXT NOT NULL
) WITHOUT ROWID;

-- What the department's page showed when it was read. A new read replaces its rows.
CREATE TABLE coop_product (
	department TEXT NOT NULL REFERENCES coop_department (path) ON DELETE CASCADE,
	ean TEXT NOT NULL,
	-- As Coop orders them, the most bought first.
	position INTEGER NOT NULL,
	name TEXT NOT NULL,
	brand TEXT NOT NULL DEFAULT '',
	-- The package, such as "500 g", or "lösvikt".
	size TEXT NOT NULL DEFAULT '',
	-- Without offers, for a package or a kilo: "24,90 kr", "14,95 kr/kg".
	price TEXT NOT NULL,
	image TEXT,
	PRIMARY KEY (department, ean)
) WITHOUT ROWID;

CREATE INDEX coop_product_ean ON coop_product (ean);

-- The product chosen for an item of the shopping list, remembered from list to list. Known by the
-- item's text in lower case, so an item whose text is changed is another item.
CREATE TABLE coop_choice (
	item TEXT PRIMARY KEY,
	-- The departments Claude would look in, as JSON ["/varor/..."].
	departments TEXT NOT NULL DEFAULT '[]',
	-- When a product was chosen, or it was found that there is none. Null until then.
	chosen_at TEXT,
	-- The week whose list it was chosen for, which tells a new choice from a remembered one.
	week_start TEXT,
	origin TEXT NOT NULL DEFAULT 'claude' CHECK (origin IN ('claude', 'hand')),
	-- Why the household should look at it, in Swedish; empty when the choice is sure.
	reason TEXT NOT NULL DEFAULT '',
	-- The product as it was last seen; no ean when there is none for the item.
	ean TEXT,
	department TEXT,
	name TEXT NOT NULL DEFAULT '',
	brand TEXT NOT NULL DEFAULT '',
	size TEXT NOT NULL DEFAULT '',
	price TEXT NOT NULL DEFAULT '',
	image TEXT,
	-- Set when the product was no longer on its department's page, which shows the most bought.
	missing INTEGER NOT NULL DEFAULT 0 CHECK (missing IN (0, 1))
) WITHOUT ROWID;

CREATE INDEX coop_choice_department ON coop_choice (department);
