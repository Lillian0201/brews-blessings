CREATE TABLE IF NOT EXISTS discounts (
    discountid SERIAL PRIMARY KEY,
    name VARCHAR(60) NOT NULL,
    percent NUMERIC(5,2) NOT NULL CHECK (percent > 0 AND percent <= 100),
    mode VARCHAR(10) NOT NULL DEFAULT 'Manual' CHECK (mode IN ('Manual', 'Fixed')),
    isactive BOOLEAN NOT NULL DEFAULT TRUE,
    createdat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_discounts_name_ci ON discounts (lower(name));

INSERT INTO discounts (name, percent, mode, isactive)
VALUES ('Senior Citizen', 20, 'Fixed', TRUE), ('PWD', 20, 'Fixed', TRUE)
ON CONFLICT DO NOTHING;
