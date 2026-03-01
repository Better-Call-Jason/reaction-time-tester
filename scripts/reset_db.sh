#!/bin/bash
cd "$(dirname "$0")/.."
read -p "This will DELETE all test data. Are you sure? (y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    rm -f data/reactions.db
    source venv/bin/activate
    python3 scripts/init_db.py
    echo "✓ Database reset"
fi
