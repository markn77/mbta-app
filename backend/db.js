const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "db", "mbta.db");
const db = new Database(dbPath);

const schema = fs.readFileSync(path.join(__dirname, "db", "schema.sql"), "utf-8");
db.exec(schema);

module.exports = db;