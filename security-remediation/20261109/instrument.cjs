// Isolated benchmark only. Aggregate counts, never SQL, parameters or records.
const fs = require('node:fs');
const pg = require('../../node_modules/pg');
const metrics = { queries: 0, connects: 0, activeConnections: 0, peakConnections: 0 };
const originalQuery = pg.Client.prototype.query;
pg.Client.prototype.query = function (...args) {
  metrics.queries++;
  return originalQuery.apply(this, args);
};
const originalConnect = pg.Client.prototype.connect;
pg.Client.prototype.connect = function (...args) {
  metrics.connects++; metrics.activeConnections++;
  metrics.peakConnections = Math.max(metrics.peakConnections, metrics.activeConnections);
  this.once('end', () => metrics.activeConnections--);
  return originalConnect.apply(this, args);
};
setInterval(() => fs.writeFileSync(process.env.REMEDIATION_METRICS, JSON.stringify(metrics)), 100).unref();
