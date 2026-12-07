const express = require("express");
const cors = require("cors");
const db = require("../db");
const { waitTimesForStop, listStops, lineSummary, dataCoverage } = require("./waitTimes");

const app = express();
app.use(cors());

app.get("/api/wait-times/summary", (req, res) => {
  res.json({ coverage: dataCoverage(db), lines: lineSummary(db) });
});

app.get("/api/wait-times/stops", (req, res) => {
  res.json(listStops(db));
});

app.get("/api/wait-times/stop", (req, res) => {
  const { route_id: routeId, stop_id: stopId } = req.query;
  if (!routeId || !stopId) {
    return res.status(400).json({ error: "route_id and stop_id are required" });
  }
  res.json(waitTimesForStop(db, routeId, stopId));
});

app.listen(3001, () => console.log("API running on http://localhost:3001"));