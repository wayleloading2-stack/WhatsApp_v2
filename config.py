import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
CORS_ORIGINS = [origin.strip() for origin in origins.split(",") if origin.strip()]
DATA_DIR = Path(os.getenv("DATA_DIR", BASE_DIR))
UPLOADS = DATA_DIR / "uploads"
PAGE_SIZE = 30
