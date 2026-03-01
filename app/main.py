#!/usr/bin/env python3
"""Reaction Time Tester — Flask Backend"""
import os
import sqlite3
import csv
import io
from flask import Flask, jsonify, request, render_template, send_from_directory, Response
from flask_cors import CORS

app = Flask(__name__,
            template_folder='templates',
            static_folder='static')
CORS(app)

DB_PATH = os.path.join(os.path.dirname(__file__), '..', 'data', 'reactions.db')


def get_db():
    """Get a database connection with row_factory."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


# ── Pages ─────────────────────────────────────────────
@app.route('/')
def index():
    """Main test interface."""
    return render_template('index.html')


@app.route('/admin')
def admin():
    """Admin dashboard with charts and data."""
    return render_template('admin.html')


# ── API ───────────────────────────────────────────────
@app.route('/api/participant', methods=['POST'])
def create_participant():
    """Create a new participant and return their ID."""
    data = request.get_json()
    required = ['age', 'gender', 'handedness', 'glasses', 'eye_color']
    if not all(k in data for k in required):
        return jsonify({'error': 'Missing fields', 'required': required}), 400

    conn = get_db()
    try:
        cursor = conn.execute(
            'INSERT INTO participants (age, gender, handedness, glasses, eye_color) VALUES (?, ?, ?, ?, ?)',
            (data['age'], data['gender'], data['handedness'], data['glasses'], data['eye_color'])
        )
        conn.commit()
        return jsonify({'id': cursor.lastrowid}), 201
    finally:
        conn.close()


@app.route('/api/trial', methods=['POST'])
def save_trial():
    """Save a single trial result."""
    data = request.get_json()
    required = ['participant_id', 'signal_type', 'reaction_time_ms', 'trial_order']
    if not all(k in data for k in required):
        return jsonify({'error': 'Missing fields', 'required': required}), 400

    conn = get_db()
    try:
        conn.execute(
            'INSERT INTO trials (participant_id, signal_type, reaction_time_ms, trial_order, is_false_start) '
            'VALUES (?, ?, ?, ?, ?)',
            (data['participant_id'], data['signal_type'],
             data['reaction_time_ms'], data['trial_order'],
             data.get('is_false_start', 0))
        )
        conn.commit()
        return jsonify({'status': 'ok'}), 201
    finally:
        conn.close()


@app.route('/api/stats')
def get_stats():
    """Get aggregate statistics by signal type."""
    conn = get_db()
    try:
        rows = conn.execute('''
            SELECT
                signal_type,
                COUNT(*) AS trial_count,
                ROUND(AVG(reaction_time_ms), 1) AS avg_ms,
                ROUND(MIN(reaction_time_ms), 1) AS min_ms,
                ROUND(MAX(reaction_time_ms), 1) AS max_ms,
                COUNT(DISTINCT participant_id) AS participant_count
            FROM trials
            WHERE is_false_start = 0
            GROUP BY signal_type
        ''').fetchall()
        return jsonify([dict(r) for r in rows])
    finally:
        conn.close()


@app.route('/api/participant_count')
def participant_count():
    """Get the total number of participants tested."""
    conn = get_db()
    try:
        count = conn.execute('SELECT COUNT(*) FROM participants').fetchone()[0]
        return jsonify({'count': count})
    finally:
        conn.close()


@app.route('/api/leaderboard')
def leaderboard():
    """Get top 10 fastest reaction times per signal type."""
    conn = get_db()
    try:
        results = {}
        for signal in ('visual', 'audible', 'combined'):
            rows = conn.execute('''
                SELECT p.age, p.gender, t.reaction_time_ms, t.signal_type
                FROM trials t
                JOIN participants p ON p.id = t.participant_id
                WHERE t.signal_type = ? AND t.is_false_start = 0
                ORDER BY t.reaction_time_ms ASC
                LIMIT 10
            ''', (signal,)).fetchall()
            results[signal] = [dict(r) for r in rows]
        return jsonify(results)
    finally:
        conn.close()


@app.route('/api/demographics')
def demographics():
    """Get reaction time breakdowns by demographic factors."""
    conn = get_db()
    try:
        rows = conn.execute('''
            SELECT * FROM participant_summary
            ORDER BY created_at DESC
        ''').fetchall()
        return jsonify([dict(r) for r in rows])
    finally:
        conn.close()


@app.route('/api/export/csv')
def export_csv():
    """Export all data as CSV."""
    conn = get_db()
    try:
        rows = conn.execute('''
            SELECT
                p.id AS participant_id,
                p.age, p.gender, p.handedness, p.glasses, p.eye_color,
                t.signal_type, t.reaction_time_ms, t.trial_order,
                t.is_false_start, t.created_at
            FROM trials t
            JOIN participants p ON p.id = t.participant_id
            ORDER BY p.id, t.trial_order
        ''').fetchall()

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(['participant_id', 'age', 'gender', 'handedness',
                        'glasses', 'eye_color', 'signal_type', 'reaction_time_ms',
                        'trial_order', 'is_false_start', 'created_at'])
        for row in rows:
            writer.writerow(row)

        return Response(
            output.getvalue(),
            mimetype='text/csv',
            headers={'Content-Disposition': 'attachment; filename=reaction_data.csv'}
        )
    finally:
        conn.close()


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)