#!/bin/bash
cd "$(dirname "$0")"
source venv/bin/activate
python3 scripts/init_db.py
echo ""
echo "Starting Flask dev server..."
echo "  → http://localhost:5000"
echo "  → Press Ctrl+C to stop"
echo ""
python3 app/main.py
