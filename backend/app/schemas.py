from datetime import datetime, timezone
from typing import Any, List

from pydantic import BaseModel, Field, field_serializer


def _iso_utc(dt: datetime) -> str:
    """把 naive datetime 按 UTC 处理，序列化为带 Z 的 ISO 字符串，
    前端 new Date() 才能按 UTC 正确解析并转成本地时间显示。"""
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_\-]+$")
    password: str = Field(min_length=6, max_length=128)
    display_name: str = Field(min_length=1, max_length=50)
    height_cm: float = Field(default=170.0, ge=50.0, le=250.0)
    weight_kg: float = Field(default=65.0, ge=20.0, le=300.0)


class UserLogin(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    username: str
    display_name: str
    height_cm: float
    weight_kg: float
    created_at: datetime

    @field_serializer("created_at")
    def _ser_created_at(self, dt: datetime) -> str:
        return _iso_utc(dt)

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class WorkoutCreate(BaseModel):
    exercise: str = Field(min_length=1, max_length=32)
    duration_sec: int = Field(default=0, ge=0, le=3600 * 6)
    reps: int = Field(default=0, ge=0, le=5000)
    avg_score: float = Field(default=0.0, ge=0.0, le=100.0)
    calories: float = Field(default=0.0, ge=0.0, le=10000.0)
    details: List[Any] = Field(default_factory=list, max_length=5000)


class WorkoutOut(BaseModel):
    id: int
    exercise: str
    started_at: datetime
    duration_sec: int
    reps: int
    avg_score: float
    calories: float
    details: List[Any]

    @field_serializer("started_at")
    def _ser_started_at(self, dt: datetime) -> str:
        return _iso_utc(dt)

    class Config:
        from_attributes = True


class WorkoutCreateResp(WorkoutOut):
    unlocked: List[str] = Field(default_factory=list)


class AchievementOut(BaseModel):
    code: str
    unlocked_at: datetime

    @field_serializer("unlocked_at")
    def _ser_unlocked_at(self, dt: datetime) -> str:
        return _iso_utc(dt)

    class Config:
        from_attributes = True


class StatsOut(BaseModel):
    total_workouts: int
    total_reps: int
    total_minutes: int
    total_calories: float
    streak_days: int
    best_scores: dict
    recent: List[WorkoutOut]
    achievements: List[AchievementOut]
