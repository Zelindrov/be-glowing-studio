import asyncio
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.seed import seed_initial_data
from app.routers import admin, auth, custom_orders, makeup, products


UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    last_error: Exception | None = None
    for attempt in range(3):
        db = SessionLocal()
        try:
            Base.metadata.create_all(bind=engine)
            seed_initial_data(db)
            last_error = None
            break
        except Exception as exc:
            last_error = exc
            db.rollback()
            if attempt < 2:
                await asyncio.sleep(2)
        finally:
            db.close()
    if last_error is not None:
        raise last_error
    yield


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, __: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "Erro interno no servidor."},
        headers={"Access-Control-Allow-Origin": "*"},
    )


@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR), html=False), name="uploads")

ROUTERS = (
    auth.router,
    products.router,
    makeup.router,
    custom_orders.router,
    admin.router,
    admin.settings_router,
)

for router in ROUTERS:
    app.include_router(router)
    app.include_router(router, prefix="/api")


@app.api_route("/", methods=["GET", "HEAD"], tags=["System"])
def root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "environment": settings.environment,
        "status": "running",
    }


@app.api_route("/health", methods=["GET", "HEAD"], tags=["System"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.api_route("/ping", methods=["GET", "HEAD"], tags=["System"])
@app.api_route("/api/ping", methods=["GET", "HEAD"], tags=["System"])
def ping() -> dict[str, str]:
    return {"status": "ok"}
