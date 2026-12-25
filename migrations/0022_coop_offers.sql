-- What Coop offers a product for beside its price (#279), as JSON:
-- [{"text": "Erbjudande 25 kr", "unit": 25, "isMember": false, "isStanding": false, "from": "...Z", "to": "...Z"}].
-- Kept with the choice too, as the rest of the product is. Empty until the department is read again.
ALTER TABLE coop_product ADD COLUMN offers TEXT NOT NULL DEFAULT '[]';
ALTER TABLE coop_choice ADD COLUMN offers TEXT NOT NULL DEFAULT '[]';
