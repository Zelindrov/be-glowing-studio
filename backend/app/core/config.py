from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


ENV_FILE_PATH = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Be Glowing API"
    environment: str = "development"
    database_url: str = "sqlite:///./be_glowing_dev.db"
    secret_key: str = "dev-secret-key-be-glowing-change-in-prod"
    access_token_expire_minutes: int = 720
    frontend_origins: str = "http://127.0.0.1:5500,http://localhost:5500"
    initial_admin_email: str = "admin@beglowing.local"
    initial_admin_password: str = "TroqueEssaSenha123!"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return value.replace("postgres://", "postgresql+psycopg://", 1)
            if value.startswith("postgresql://"):
                return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def cors_origins(self) -> list[str]:
        origins: list[str] = []
        for raw_origin in self.frontend_origins.split(","):
            cleaned = raw_origin.strip().strip('"').strip("'").rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins


settings = Settings()
