import os
from pathlib import Path
from dotenv import load_dotenv

# Resolve the project root directory and load the .env file
root_dir = Path(__file__).resolve().parent.parent
load_dotenv(dotenv_path=root_dir / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/order_supervisor")

# Normalize database URL scheme to use psycopg (v3) dialect
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)

TEMPORAL_ADDRESS=os.getenv("TEMPORAL_ADDRESS", "localhost:7233")
OLLAMA_BASE_URL=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_CLASSIFIER_MODEL=os.getenv("OLLAMA_CLASSIFIER_MODEL", "tinyllama")
OLLAMA_SUPERVISOR_MODEL=os.getenv("OLLAMA_SUPERVISOR_MODEL", "qwen2.5:1.5b")

