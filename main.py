from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from config import BASE_DIR, CORS_ORIGINS
from database import Base, engine
from routers import api, chat
from seed import seed


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    seed()
    yield


app = FastAPI(title="WhatsApp 2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(api.router)
app.include_router(chat.router)


@app.exception_handler(RequestValidationError)
async def invalid_data(request: Request, error: RequestValidationError):
    return JSONResponse({"detail": "Проверьте поля и формат данных"}, status_code=422)


frontend = BASE_DIR.parent / "frontend" / "dist"
if frontend.is_dir():
    app.mount("/", StaticFiles(directory=frontend, html=True))
