const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../../vascular_core.db');

const db = new Database(DB_PATH);

// Enforce foreign key constraints on every connection
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS vessels (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT    NOT NULL UNIQUE,
    type TEXT    NOT NULL CHECK(type IN ('Artery','Vein','Capillary')),
    current_oxygen_level  REAL    NOT NULL DEFAULT 0.0,
    max_biomass_capacity  INTEGER NOT NULL DEFAULT 100
  );

  CREATE TABLE IF NOT EXISTS blood_flow (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    source_vessel_id INTEGER NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
    target_vessel_id INTEGER NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
    flow_rate        REAL    NOT NULL DEFAULT 0.0,
    is_blocked       INTEGER NOT NULL DEFAULT 0 CHECK(is_blocked IN (0,1)),
    UNIQUE(source_vessel_id, target_vessel_id)
  );

  CREATE TABLE IF NOT EXISTS entity_library (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    name               TEXT    NOT NULL UNIQUE,
    type               TEXT    NOT NULL CHECK(type IN ('RedCell','WhiteCell','Pathogen')),
    energy_consumption REAL    NOT NULL DEFAULT 0.0
  );

  CREATE TABLE IF NOT EXISTS unit_populations (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    vessel_id INTEGER NOT NULL REFERENCES vessels(id)        ON DELETE CASCADE,
    entity_id INTEGER NOT NULL REFERENCES entity_library(id) ON DELETE CASCADE,
    count     INTEGER NOT NULL DEFAULT 0 CHECK(count >= 0),
    UNIQUE(vessel_id, entity_id)
  );
`);

module.exports = db;
