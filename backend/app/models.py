from datetime import datetime

from sqlalchemy import JSON, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    display_name = Column(String(50), nullable=False)
    height_cm = Column(Float, default=170.0)
    weight_kg = Column(Float, default=65.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    workouts = relationship("Workout", back_populates="user", cascade="all, delete-orphan")
    achievements = relationship("Achievement", back_populates="user", cascade="all, delete-orphan")


class Workout(Base):
    __tablename__ = "workouts"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    exercise = Column(String(32), nullable=False)  # squat / pushup / lunge / plank / jumping_jack
    started_at = Column(DateTime, default=datetime.utcnow)
    duration_sec = Column(Integer, default=0)
    reps = Column(Integer, default=0)
    avg_score = Column(Float, default=0.0)
    calories = Column(Float, default=0.0)
    # per-rep details: [{rep:1, score:85, issues:["膝盖超过脚尖"]}, ...]
    details = Column(JSON, default=list)

    user = relationship("User", back_populates="workouts")


class Achievement(Base):
    __tablename__ = "achievements"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    code = Column(String(32), nullable=False)  # first_workout / streak_3 / total_100_reps...
    unlocked_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="achievements")
