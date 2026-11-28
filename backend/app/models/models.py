from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import relationship
from app.database import Base

class User(Base):
    __tablename__ = "users"
    user_id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)  # "doctor" or "patient"
    created_at = Column(DateTime, default=datetime.utcnow)

class PatientProfile(Base):
    __tablename__ = "patient_profiles"
    patient_id = Column(Integer, primary_key=True, index=True)
    patient_code = Column(String(20), unique=True, index=True)  # e.g., RT-1001
    user_id = Column(Integer, ForeignKey("users.user_id"), unique=True)
    assigned_doctor_id = Column(Integer, ForeignKey("users.user_id"))
    age = Column(Integer, nullable=True)
    contact = Column(String(50), nullable=True)
    clinical_summary = Column(Text, nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    doctor = relationship("User", foreign_keys=[assigned_doctor_id])

class ExerciseLibrary(Base):
    __tablename__ = "exercise_library"
    exercise_id = Column(String(30), primary_key=True, index=True)  # e.g., hand_1, shld_1, knee_1
    exercise_name = Column(String(120), nullable=False)
    category = Column(String(60), nullable=False)  # Hand & Wrist, Shoulder, Knee
    body_region = Column(String(60), nullable=False)
    difficulty = Column(String(30), default="Beginner")
    description = Column(Text, nullable=False)
    instructions = Column(Text, nullable=False)
    video_path = Column(String(255), nullable=False)
    tracking_supported = Column(Boolean, default=True)
    tracking_module_id = Column(String(50), nullable=True)
    precautions = Column(Text, nullable=True)
    active = Column(Boolean, default=True)

class RehabilitationPlan(Base):
    __tablename__ = "rehabilitation_plans"
    plan_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.patient_id"))
    doctor_id = Column(Integer, ForeignKey("users.user_id"))
    condition_category = Column(String(80), nullable=False)
    affected_region = Column(String(80), nullable=False)
    affected_side = Column(String(30), default="Right")
    restrictions = Column(Text, nullable=True)
    goals = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    start_date = Column(String(20), nullable=False)
    end_date = Column(String(20), nullable=False)
    assessment_interval = Column(Integer, default=3)  # in days
    next_assessment_date = Column(String(20), nullable=True)
    status = Column(String(30), default="Active")  # Active, Paused, Completed
    created_at = Column(DateTime, default=datetime.utcnow)

class PlanExercise(Base):
    __tablename__ = "plan_exercises"
    plan_exercise_id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("rehabilitation_plans.plan_id"))
    exercise_id = Column(String(30), ForeignKey("exercise_library.exercise_id"))
    sets = Column(Integer, default=2)
    reps = Column(Integer, default=10)
    duration_sec = Column(Integer, nullable=True)
    daily_frequency = Column(Integer, default=2)
    schedule = Column(String(100), default="Morning & Evening")
    assessment_enabled = Column(Boolean, default=True)
    active = Column(Boolean, default=True)

    exercise = relationship("ExerciseLibrary")

class DailySession(Base):
    __tablename__ = "daily_sessions"
    session_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.patient_id"))
    plan_exercise_id = Column(Integer, ForeignKey("plan_exercises.plan_exercise_id"))
    scheduled_date = Column(String(20), nullable=False)
    session_slot = Column(String(40), default="Morning")
    completion_status = Column(String(30), default="Pending")  # Completed, Pending, Not Reported
    completion_timestamp = Column(DateTime, nullable=True)
    completion_source = Column(String(40), default="Patient-reported")

class Assessment(Base):
    __tablename__ = "assessments"
    assessment_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.patient_id"))
    plan_id = Column(Integer, ForeignKey("rehabilitation_plans.plan_id"))
    assessment_date = Column(String(30), nullable=False)
    status = Column(String(30), default="Completed")
    tracking_quality = Column(String(40), default="Good")
    notes = Column(Text, nullable=True)

class AssessmentExercise(Base):
    __tablename__ = "assessment_exercises"
    assessment_exercise_id = Column(Integer, primary_key=True, index=True)
    assessment_id = Column(Integer, ForeignKey("assessments.assessment_id"))
    exercise_id = Column(String(30), ForeignKey("exercise_library.exercise_id"))
    reps_recorded = Column(Integer, default=0)
    measurement_summary = Column(JSON, nullable=True)  # e.g., {"max_angle": 152, "avg_angle": 144, "unit": "deg"}
    movement_trace = Column(JSON, nullable=True)       # list of sampled angle points for charts
    tracking_status = Column(String(40), default="Completed")

    exercise = relationship("ExerciseLibrary")

class AssessmentFeedback(Base):
    __tablename__ = "assessment_feedback"
    feedback_id = Column(Integer, primary_key=True, index=True)
    assessment_id = Column(Integer, ForeignKey("assessments.assessment_id"))
    exercise_id = Column(String(30), ForeignKey("exercise_library.exercise_id"), nullable=True)
    discomfort_level = Column(String(40), default="No discomfort")
    discomfort_location = Column(String(120), default="None")
    difficulty = Column(String(40), default="Moderate")
    comments = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class DoctorNote(Base):
    __tablename__ = "doctor_notes"
    note_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.patient_id"))
    plan_id = Column(Integer, ForeignKey("rehabilitation_plans.plan_id"))
    doctor_id = Column(Integer, ForeignKey("users.user_id"))
    note = Column(Text, nullable=False)
    next_review_date = Column(String(20), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class Notification(Base):
    __tablename__ = "notifications"
    notification_id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.user_id"))
    title = Column(String(120), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(40), default="reminder")
    created_at = Column(DateTime, default=datetime.utcnow)
    read_status = Column(Boolean, default=False)

class PlanHistory(Base):
    __tablename__ = "plan_history"
    history_id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("rehabilitation_plans.plan_id"))
    changed_by = Column(Integer, ForeignKey("users.user_id"))
    change_summary = Column(Text, nullable=False)
    changed_at = Column(DateTime, default=datetime.utcnow)