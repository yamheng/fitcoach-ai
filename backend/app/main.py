from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import auth, exercises, workouts

Base.metadata.create_all(bind=engine)

app = FastAPI(title="FitCoach AI", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(exercises.router)
app.include_router(workouts.router)


@app.get("/")
def root():
    return {"service": "FitCoach AI", "status": "ok"}


@app.get("/api/health")
def health():
    return {"status": "healthy"}
