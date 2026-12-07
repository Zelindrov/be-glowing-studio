from collections import defaultdict, deque
from threading import Lock
from time import monotonic
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import create_access_token, get_current_admin, verify_password
from app.models import Admin
from app.schemas import AdminResponse, LoginRequest, TokenResponse


router = APIRouter(prefix="/auth", tags=["Auth"])

LOGIN_RATE_LIMIT_MAX_ATTEMPTS = 5
LOGIN_RATE_LIMIT_WINDOW_SECONDS = 60.0
login_attempts_by_ip: dict[str, deque[float]] = defaultdict(deque)
login_rate_lock = Lock()


def get_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for.strip():
        return forwarded_for.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_login_rate_limit(client_ip: str) -> None:
    now = monotonic()
    with login_rate_lock:
        attempts = login_attempts_by_ip[client_ip]
        while attempts and now - attempts[0] >= LOGIN_RATE_LIMIT_WINDOW_SECONDS:
            attempts.popleft()
        if len(attempts) >= LOGIN_RATE_LIMIT_MAX_ATTEMPTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas tentativas de login. Aguarde 1 minuto e tente novamente.",
            )
        attempts.append(now)


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    enforce_login_rate_limit(get_client_ip(request))
    normalized_email = payload.email.strip().lower()
    stmt = select(Admin).where(func.lower(Admin.email) == normalized_email)
    admin = db.scalar(stmt)
    if admin is None or not verify_password(payload.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha inválidos.",
        )
    access_token = create_access_token(subject=admin.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        admin=AdminResponse.model_validate(admin),
    )


@router.get("/me", response_model=AdminResponse)
def get_me(current_admin: Admin = Depends(get_current_admin)) -> AdminResponse:
    return AdminResponse.model_validate(current_admin)
