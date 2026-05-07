from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Achievement, User, Workout
from ..schemas import (
    StatsOut,
    WorkoutCreate,
    WorkoutCreateResp,
    WorkoutOut,
)
from ..security import get_current_user

router = APIRouter(prefix="/api/workouts", tags=["workouts"])

# 本地时区，用于日连续打卡计算
# 使用用户电脑当前时区，避免 UTC 导致凌晨打卡漂移
LOCAL_TZ = datetime.now().astimezone().tzinfo

ACHIEVEMENT_RULES = {
    "first_workout": lambda stats: stats["total_workouts"] >= 1,
    "reps_50": lambda stats: stats["total_reps"] >= 50,
    "reps_200": lambda stats: stats["total_reps"] >= 200,
    "reps_1000": lambda stats: stats["total_reps"] >= 1000,
    "streak_3": lambda stats: stats["streak_days"] >= 3,
    "streak_7": lambda stats: stats["streak_days"] >= 7,
    "perfect_rep": lambda stats: stats["best_single_score"] >= 95,
    "five_exercises": lambda stats: stats["exercises_tried"] >= 5,
}


def _local_date(dt: datetime):
    """把存库的 naive UTC 时间转换为本地日期。"""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(LOCAL_TZ).date()


def _compute_streak(workouts: List[Workout]) -> int:
    if not workouts:
        return 0
    days = sorted({_local_date(w.started_at) for w in workouts}, reverse=True)
    today = datetime.now(LOCAL_TZ).date()
    if days[0] not in (today, today - timedelta(days=1)):
        return 0
    streak = 1
    for i in range(1, len(days)):
        if days[i - 1] - days[i] == timedelta(days=1):
            streak += 1
        else:
            break
    return streak


def _check_achievements(db: Session, user: User) -> List[Achievement]:
    workouts = db.query(Workout).filter(Workout.user_id == user.id).all()
    stats = {
        "total_workouts": len(workouts),
        "total_reps": sum(w.reps for w in workouts),
        "streak_days": _compute_streak(workouts),
        "best_single_score": max((w.avg_score for w in workouts), default=0),
        "exercises_tried": len({w.exercise for w in workouts}),
    }
    existing_codes = {a.code for a in user.achievements}
    unlocked: List[Achievement] = []
    for code, rule in ACHIEVEMENT_RULES.items():
        if code in existing_codes:
            continue
        if rule(stats):
            ach = Achievement(user_id=user.id, code=code)
            db.add(ach)
            unlocked.append(ach)
    if unlocked:
        db.commit()
        for a in unlocked:
            db.refresh(a)
    return unlocked


@router.post("", response_model=WorkoutCreateResp)
def create_workout(
    body: WorkoutCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if body.exercise not in {"squat", "pushup", "lunge", "plank", "jumping_jack"}:
        raise HTTPException(400, "未知动作类型")
    if body.reps < 0 or body.duration_sec < 0 or body.avg_score < 0 or body.avg_score > 100:
        raise HTTPException(400, "参数越界")
    w = Workout(
        user_id=user.id,
        exercise=body.exercise,
        duration_sec=body.duration_sec,
        reps=body.reps,
        avg_score=body.avg_score,
        calories=body.calories,
        details=body.details,
    )
    db.add(w)
    db.commit()
    db.refresh(w)
    # 需要重新加载 achievements 关系
    db.refresh(user)
    unlocked = _check_achievements(db, user)
    resp = WorkoutCreateResp.model_validate(w)
    resp.unlocked = [a.code for a in unlocked]
    return resp


@router.get("", response_model=List[WorkoutOut])
def list_workouts(
    limit: int = 50,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    limit = max(1, min(limit, 200))
    rows = (
        db.query(Workout)
        .filter(Workout.user_id == user.id)
        .order_by(Workout.started_at.desc())
        .limit(limit)
        .all()
    )
    return rows


@router.get("/stats", response_model=StatsOut)
def stats(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    workouts = (
        db.query(Workout)
        .filter(Workout.user_id == user.id)
        .order_by(Workout.started_at.desc())
        .all()
    )

    best_scores_raw = (
        db.query(Workout.exercise, func.max(Workout.avg_score))
        .filter(Workout.user_id == user.id)
        .group_by(Workout.exercise)
        .all()
    )
    best_scores = {ex: round(score or 0, 1) for ex, score in best_scores_raw}

    achievements = (
        db.query(Achievement)
        .filter(Achievement.user_id == user.id)
        .order_by(Achievement.unlocked_at.desc())
        .all()
    )

    return StatsOut(
        total_workouts=len(workouts),
        total_reps=sum(w.reps for w in workouts),
        total_minutes=sum(w.duration_sec for w in workouts) // 60,
        total_calories=round(sum(w.calories for w in workouts), 1),
        streak_days=_compute_streak(workouts),
        best_scores=best_scores,
        recent=workouts[:10],
        achievements=achievements,
    )
