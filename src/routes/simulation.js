const { Router } = require('express');
const db = require('../db/database');

const router = Router();

// GET /simulation/state
// Returns the complete system snapshot: vessels + their outbound connections + populations
router.get('/state', (req, res) => {
  const vessels = db.prepare('SELECT * FROM vessels').all();

  const connections = db
    .prepare('SELECT * FROM blood_flow')
    .all()
    .map(c => ({ ...c, is_blocked: !!c.is_blocked }));

  const populations = db
    .prepare(`
      SELECT up.id, up.vessel_id, up.entity_id, up.count,
             el.name AS entity_name, el.type AS entity_type, el.energy_consumption
      FROM unit_populations up
      JOIN entity_library el ON el.id = up.entity_id
    `)
    .all();

  // Nest connections and populations under each vessel for convenience
  const vesselMap = vessels.map(v => ({
    ...v,
    outbound_connections: connections.filter(c => c.source_vessel_id === v.id),
    populations: populations.filter(p => p.vessel_id === v.id)
  }));

  return res.json({
    tick_received_at: new Date().toISOString(),
    vessel_count: vessels.length,
    connection_count: connections.length,
    vessels: vesselMap
  });
});

// POST /simulation/sync
// Accepts a modified state object from the simulation engine and bulk-updates the DB.
// Expected body shape mirrors the GET /simulation/state response.
router.post('/sync', (req, res) => {
  const { vessels } = req.body;

  if (!Array.isArray(vessels)) {
    return res.status(400).json({ error: '"vessels" array is required in the request body' });
  }

  const updateVessel = db.prepare(
    'UPDATE vessels SET current_oxygen_level = ?, max_biomass_capacity = ? WHERE id = ?'
  );
  const upsertPopulation = db.prepare(`
    INSERT INTO unit_populations (vessel_id, entity_id, count)
    VALUES (?, ?, ?)
    ON CONFLICT(vessel_id, entity_id) DO UPDATE SET count = excluded.count
  `);
  const updateFlow = db.prepare(
    'UPDATE blood_flow SET flow_rate = ?, is_blocked = ? WHERE id = ?'
  );

  const errors = [];
  let vessels_updated = 0;
  let populations_updated = 0;
  let connections_updated = 0;

  const syncAll = db.transaction(() => {
    for (const v of vessels) {
      if (v.id === undefined) {
        errors.push({ vessel: v, error: 'missing id — skipped' });
        continue;
      }

      const existing = db.prepare('SELECT id FROM vessels WHERE id = ?').get(v.id);
      if (!existing) {
        errors.push({ vessel_id: v.id, error: 'vessel not found — skipped' });
        continue;
      }

      if (v.current_oxygen_level !== undefined || v.max_biomass_capacity !== undefined) {
        const current = db.prepare('SELECT * FROM vessels WHERE id = ?').get(v.id);
        updateVessel.run(
          v.current_oxygen_level   ?? current.current_oxygen_level,
          v.max_biomass_capacity   ?? current.max_biomass_capacity,
          v.id
        );
        vessels_updated++;
      }

      if (Array.isArray(v.populations)) {
        for (const pop of v.populations) {
          if (pop.entity_id === undefined || pop.count === undefined) {
            errors.push({ vessel_id: v.id, population: pop, error: 'entity_id and count required — skipped' });
            continue;
          }
          upsertPopulation.run(v.id, pop.entity_id, Math.max(0, pop.count));
          populations_updated++;
        }
      }

      if (Array.isArray(v.outbound_connections)) {
        for (const conn of v.outbound_connections) {
          if (conn.id === undefined) {
            errors.push({ vessel_id: v.id, connection: conn, error: 'connection id required — skipped' });
            continue;
          }
          const existingConn = db.prepare('SELECT id FROM blood_flow WHERE id = ?').get(conn.id);
          if (!existingConn) {
            errors.push({ connection_id: conn.id, error: 'connection not found — skipped' });
            continue;
          }
          updateFlow.run(
            conn.flow_rate  ?? 0.0,
            conn.is_blocked ? 1 : 0,
            conn.id
          );
          connections_updated++;
        }
      }
    }
  });

  try {
    syncAll();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  return res.json({
    synced_at: new Date().toISOString(),
    vessels_updated,
    populations_updated,
    connections_updated,
    ...(errors.length > 0 && { warnings: errors })
  });
});

module.exports = router;
