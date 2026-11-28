from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import Base, engine, SessionLocal
from app.routes.api import router
from app.seed import seed_database

# Create all SQLite tables on startup
Base.metadata.create_all(bind=engine)

# Populate initial doctors, patients, and 12 exercises
db = SessionLocal()
try:
    seed_database(db)
finally:
    db.close()

app = FastAPI(title="RehabTrack Clinical Rehabilitation API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

@app.get("/")
def root():
    return {"status": "RehabTrack Backend Running", "docs": "/docs"}