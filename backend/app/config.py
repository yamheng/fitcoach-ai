import os
import secrets
from pathlib import Path

from pydantic_settings import BaseSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _default_db_url() -> str:
    return f"sqlite:///{BACKEND_DIR / 'fitcoach.db'}"


def _resolve_secret_key() -> str:
    """本地：持久化到 .secret_key 文件，避免重启后 token 全部失效。
    生产：由环境变量 SECRET_KEY 注入，本文件不应被使用。"""
    env = os.environ.get("SECRET_KEY")
    if env:
        return env
    key_file = BACKEND_DIR / ".secret_key"
    if key_file.exists():
        try:
            return key_file.read_text().strip()
        except OSError:
            pass
    k = secrets.token_urlsafe(48)
    try:
        key_file.write_text(k)
    except OSError:
        pass
    return k


class Settings(BaseSettings):
    database_url: str = os.environ.get("DATABASE_URL") or _default_db_url()
    secret_key: str = _resolve_secret_key()
    access_token_expire_minutes: int = 60 * 24 * 7
    algorithm: str = "HS256"
    # 逗号分隔：https://fitcoach-xxx.vercel.app,https://custom.example.com
    # 默认 "*" 允许所有来源（仅用于开发）
    cors_origins: str = os.environ.get("CORS_ORIGINS", "*")

    @property
    def cors_list(self):
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
