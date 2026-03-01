#!/usr/bin/env python3
"""Initialize the reaction time tester database from scratch."""
import os
import sqlite3

DB_DIR = os.path.join(os.path.dirname(__file__), '..', 'data')
DB_PATH = os.path.join(DB_DIR, 'reactions.db')

SCHEMA = """
CREATE TABLE IF NOT EXISTS participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL CHECK(gender IN ('boy', 'girl', 'other')),
    handedness TEXT NOT NULL CHECK(handedness IN ('left', 'right')),
    glasses TEXT NOT NULL CHECK(glasses IN ('yes', 'no')),
    eye_color TEXT NOT NULL DEFAULT 'unknown',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL,
    signal_type TEXT NOT NULL CHECK(signal_type IN ('visual', 'audible', 'combined')),
    reaction_time_ms REAL NOT NULL,
    trial_order INTEGER NOT NULL,
    is_false_start INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (participant_id) REFERENCES participants(id)
);

CREATE INDEX IF NOT EXISTS idx_trials_participant ON trials(participant_id);
CREATE INDEX IF NOT EXISTS idx_trials_signal_type ON trials(signal_type);

CREATE VIEW IF NOT EXISTS participant_summary AS
SELECT
    p.id,
    p.age,
    p.gender,
    p.handedness,
    p.glasses,
    p.eye_color,
    p.created_at,
    COUNT(t.id) AS total_trials,
    AVG(CASE WHEN t.signal_type = 'visual'   AND t.is_false_start = 0 THEN t.reaction_time_ms END) AS avg_visual_ms,
    AVG(CASE WHEN t.signal_type = 'audible'  AND t.is_false_start = 0 THEN t.reaction_time_ms END) AS avg_audible_ms,
    AVG(CASE WHEN t.signal_type = 'combined' AND t.is_false_start = 0 THEN t.reaction_time_ms END) AS avg_combined_ms
FROM participants p
LEFT JOIN trials t ON t.participant_id = p.id
GROUP BY p.id;
"""

def init_db():
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.commit()
    conn.close()
    print(f"✓ Database initialized at {os.path.abspath(DB_PATH)}")

if __name__ == '__main__':
    init_db()