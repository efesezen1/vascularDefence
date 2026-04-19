const { Router } = require('express');
const db = require('../db/database');

const router = Router();

// POST /vessels
router.post('/', (req, res) => {
  const { name, type, current_oxygen_level = 0.0, max_biomass_capacity = 100 } = req.body;

  if (!name || !type) {
    return res.status(400).json({ error: 'name and type are required' });
  }

  const validTypes = ['Artery', 'Vein', 'Capillary'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: `type must be one of: ${validTypes.join(', ')}` });
  }

  try {
    const stmt = db.prepare(
      'INSERT INTO vessels (name, type, current_oxygen_level, max_biomass_capacity) VALUES (?, ?, ?, ?)'
    );
    const result = stmt.run(name, type, current_oxygen_level, max_biomass_capacity);
    const vessel = db.prepare('SELECT * FROM vessels WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json(vessel);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: `Vessel with name "${name}" already exists` });
    }
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /vessels/:id/inject
router.patch('/:id/inject', (req, res) => {
  const vesselId = parseInt(req.params.id, 10);
  const { entity_id, count_delta, oxygen_delta } = req.body;

  const vessel = db.prepare('SELECT * FROM vessels WHERE id = ?').get(vesselId);
  if (!vessel) {
    return res.status(404).json({ error: `Vessel ${vesselId} not found` });
  }

  const results = {};

  // Adjust oxygen level
  if (oxygen_delta !== undefined) {
    const newOxygen = Math.max(0, vessel.current_oxygen_level + oxygen_delta);
    db.prepare('UPDATE vessels SET current_oxygen_level = ? WHERE id = ?').run(newOxygen, vesselId);
    results.oxygen = { previous: vessel.current_oxygen_level, current: newOxygen };
  }

  // Adjust unit population
  if (entity_id !== undefined && count_delta !== undefined) {
    const entity = db.prepare('SELECT * FROM entity_library WHERE id = ?').get(entity_id);
    if (!entity) {
      return res.status(404).json({ error: `Entity ${entity_id} not found in library` });
    }

    const existing = db
      .prepare('SELECT * FROM unit_populations WHERE vessel_id = ? AND entity_id = ?')
      .get(vesselId, entity_id);

    if (existing) {
      const newCount = Math.max(0, existing.count + count_delta);
      db.prepare('UPDATE unit_populations SET count = ? WHERE vessel_id = ? AND entity_id = ?').run(
        newCount, vesselId, entity_id
      );
      results.population = { entity_id, previous: existing.count, current: newCount };
    } else {
      if (count_delta < 0) {
        return res.status(400).json({ error: 'Cannot inject a negative count into a non-existent population' });
      }
      db.prepare(
        'INSERT INTO unit_populations (vessel_id, entity_id, count) VALUES (?, ?, ?)'
      ).run(vesselId, entity_id, count_delta);
      results.population = { entity_id, previous: 0, current: count_delta };
    }
  }

  if (Object.keys(results).length === 0) {
    return res.status(400).json({ error: 'Provide at least one of: oxygen_delta, entity_id+count_delta' });
  }

  return res.json({ vessel_id: vesselId, injected: results });
});

module.exports = router;
