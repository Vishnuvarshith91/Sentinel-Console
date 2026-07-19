#!/bin/bash
echo "Starting FastAPI Backend server..."
cd "$(dirname "$0")/../backend"
source venv/bin/activate
python -m uvicorn app:app --reload --port 8000
