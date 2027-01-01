-- Set when the household has chosen a product again though its department's page no longer showed it
-- (#309). It is then not asked to look at it again, until it chooses another. See
-- docs/beslut/0032-varor-hos-coop.md.
ALTER TABLE coop_choice ADD COLUMN kept INTEGER NOT NULL DEFAULT 0 CHECK (kept IN (0, 1));
