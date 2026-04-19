const { Router } = require('express');
const db = require('../db/database');

const router = Router();

// POST /flow-connections
router.post('/', (req, res) => {
  const { source_vessel_id, target_vessel_id, flow_rate = 0.0, is_blocked = false } = req.body;

  if (source_vessel_id === undefined || target_vessel_id === undefined) {
    return res.status(400).json({ error: 'source_vessel_id and target_vessel_id are required' });
  }

  if (source_vessel_id === target_vessel_id) {
    return res.status(400).json({ error: 'A vessel cannot connect to itself' });
  }

  // Validate both vessels exist before attempting insert
  const source = db.prepare('SELECT id FROM vessels WHERE id = ?').get(source_vessel_id);
  if (!source) {
    return res.status(404).json({ error: `source_vessel_id ${source_vessel_id} does not exist` });
  }

  const target = db.prepare('SELECT id FROM vessels WHERE id = ?').get(target_vessel_id);
  if (!target) {
    return res.status(404).json({ error: `target_vessel_id ${target_vessel_id} does not exist` });
  }

  try {
    const stmt = db.prepare(
      'INSERT INTO blood_flow (source_vessel_id, target_vessel_id, flow_rate, is_blocked) VALUES (?, ?, ?, ?)'
    );
    const result = stmt.run(source_vessel_id, target_vessel_id, flow_rate, is_blocked ? 1 : 0);
    const connection = db.prepare('SELECT * FROM blood_flow WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ ...connection, is_blocked: !!connection.is_blocked });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        error: `A connection from vessel ${source_vessel_id} to vessel ${target_vessel_id} already exists`
      });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
