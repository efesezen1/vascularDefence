const { Router } = require('express');
const db = require('../db/database');

const router = Router();

// POST /entities
router.post('/', (req, res) => {
  const { name, type, energy_consumption = 0.0 } = req.body;

  if (!name || !type) {
    return res.status(400).json({ error: 'name and type are required' });
  }

  const validTypes = ['RedCell', 'WhiteCell', 'Pathogen'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: `type must be one of: ${validTypes.join(', ')}` });
  }

  try {
    const stmt = db.prepare(
      'INSERT INTO entity_library (name, type, energy_consumption) VALUES (?, ?, ?)'
    );
    const result = stmt.run(name, type, energy_consumption);
    const entity = db.prepare('SELECT * FROM entity_library WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json(entity);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: `Entity with name "${name}" already exists` });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
