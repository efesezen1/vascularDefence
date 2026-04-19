const express = require('express');

const vesselsRouter      = require('./routes/vessels');
const flowRouter         = require('./routes/flowConnections');
const entitiesRouter     = require('./routes/entities');
const simulationRouter   = require('./routes/simulation');

const app  = express();
const PORT = 3000;

app.use(express.json());

app.use('/vessels',          vesselsRouter);
app.use('/flow-connections', flowRouter);
app.use('/entities',         entitiesRouter);
app.use('/simulation',       simulationRouter);

// 404 catch-all
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error', detail: err.message });
});

app.listen(PORT, () => {
  console.log(`Vascular Defence API listening on http://localhost:${PORT}`);
});

module.exports = app;
