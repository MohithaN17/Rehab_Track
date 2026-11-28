from datetime import datetime, timedelta
from io import BytesIO
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from app.database import get_db
from app.models.models import (
    User, PatientProfile, ExerciseLibrary, RehabilitationPlan,
    PlanExercise, DailySession, Assessment, AssessmentExercise,
    AssessmentFeedback, DoctorNote, Notification, PlanHistory
)
from app.security.auth import (
    verify_password, get_password_hash, create_access_token,
    get_current_user, require_doctor
)

router = APIRouter(prefix="/api")

# ---------------- Pydantic Schemas ----------------
class LoginRequest(BaseModel):
    email: str
    password: str
    expected_role: Optional[str] = None

class CreatePatientRequest(BaseModel):
    name: str
    email: str
    password: str = "patient123"
    age: Optional[int] = None
    contact: Optional[str] = None
    clinical_summary: Optional[str] = ""

class PlanExerciseInput(BaseModel):
    exercise_id: str
    sets: int = 2
    reps: int = 10
    duration_sec: Optional[int] = None
    daily_frequency: int = 2
    schedule: str = "Morning & Evening"
    assessment_enabled: bool = True

class CreateOrUpdatePlanRequest(BaseModel):
    patient_id: int
    condition_category: str
    affected_region: str
    affected_side: str = "Right"
    restrictions: Optional[str] = ""
    goals: Optional[str] = ""
    notes: Optional[str] = ""
    start_date: str
    end_date: str
    assessment_interval: int = 3
    exercises: List[PlanExerciseInput]

class SessionToggleRequest(BaseModel):
    session_id: int
    completion_status: str  # "Completed" or "Pending"

class AssessmentExerciseSubmission(BaseModel):
    exercise_id: str
    reps_recorded: int
    max_angle: float
    avg_angle: float
    unit: str = "deg"
    metric_label: str = "Peak Range of Motion"
    movement_trace: List[float] = []
    discomfort_level: str = "No discomfort"
    discomfort_location: str = "None"
    difficulty: str = "Moderate"
    comments: str = ""

class SubmitAssessmentRequest(BaseModel):
    tracking_quality: str = "Good"
    notes: Optional[str] = ""
    exercises: List[AssessmentExerciseSubmission]

class DoctorNoteRequest(BaseModel):
    note: str
    next_review_date: Optional[str] = None

# ---------------- Auth Endpoints ----------------
@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if payload.expected_role and user.role != payload.expected_role:
        raise HTTPException(status_code=403, detail=f"Account is registered as '{user.role}', not '{payload.expected_role}'")

    token = create_access_token({"sub": str(user.user_id), "role": user.role})
    profile = None
    if user.role == "patient":
        prof = db.query(PatientProfile).filter(PatientProfile.user_id == user.user_id).first()
        if prof:
            profile = {"patient_id": prof.patient_id, "patient_code": prof.patient_code}

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "user_id": user.user_id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "profile": profile
        }
    }

@router.get("/auth/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    profile = None
    if current_user.role == "patient":
        prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.user_id).first()
        if prof:
            profile = {"patient_id": prof.patient_id, "patient_code": prof.patient_code}
    return {
        "user_id": current_user.user_id,
        "name": current_user.name,
        "email": current_user.email,
        "role": current_user.role,
        "profile": profile
    }

# ---------------- Exercise Library ----------------
@router.get("/exercises")
def list_exercises(category: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(ExerciseLibrary).filter(ExerciseLibrary.active == True)
    if category and category != "All":
        q = q.filter(ExerciseLibrary.category == category)
    return q.all()

# ---------------- Doctor Endpoints (Isolated by assigned_doctor_id) ----------------
@router.get("/doctor/dashboard")
def doctor_dashboard(doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    today_str = str(datetime.utcnow().date())
    # Strictly filter to ONLY patients assigned to this logged-in doctor
    profiles = db.query(PatientProfile).filter(PatientProfile.assigned_doctor_id == doctor.user_id).all()

    patient_rows = []
    active_plans_count = 0
    due_assessments_count = 0

    for prof in profiles:
        p_user = db.query(User).filter(User.user_id == prof.user_id).first()
        plan = db.query(RehabilitationPlan).filter(
            RehabilitationPlan.patient_id == prof.patient_id,
            RehabilitationPlan.status == "Active"
        ).order_by(RehabilitationPlan.plan_id.desc()).first()

        sessions = db.query(DailySession).filter(DailySession.patient_id == prof.patient_id).all()
        completed_s = sum(1 for s in sessions if s.completion_status == "Completed")
        adherence = round((completed_s / len(sessions)) * 100) if sessions else 0

        last_assess = db.query(Assessment).filter(
            Assessment.patient_id == prof.patient_id
        ).order_by(Assessment.assessment_id.desc()).first()

        if plan:
            active_plans_count += 1
            if plan.next_assessment_date and plan.next_assessment_date <= today_str:
                due_assessments_count += 1

        patient_rows.append({
            "patient_id": prof.patient_id,
            "patient_code": prof.patient_code,
            "name": p_user.name if p_user else "Patient",
            "email": p_user.email if p_user else "",
            "age": prof.age,
            "contact": prof.contact,
            "clinical_summary": prof.clinical_summary,
            "condition_category": plan.condition_category if plan else "Unassigned",
            "affected_region": plan.affected_region if plan else "-",
            "affected_side": plan.affected_side if plan else "-",
            "plan_status": plan.status if plan else "No Active Plan",
            "adherence_rate": adherence,
            "last_assessment_date": last_assess.assessment_date if last_assess else "None yet",
            "next_assessment_date": plan.next_assessment_date if plan else "-"
        })

    return {
        "doctor_name": doctor.name,
        "summary": {
            "total_patients": len(profiles),
            "active_plans": active_plans_count,
            "assessments_due": due_assessments_count,
            "avg_adherence": round(sum(r["adherence_rate"] for r in patient_rows) / len(patient_rows)) if patient_rows else 0
        },
        "patients": patient_rows
    }

@router.post("/doctor/patients")
def register_patient(payload: CreatePatientRequest, doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.strip().lower()).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        name=payload.name.strip(),
        email=payload.email.strip().lower(),
        password_hash=get_password_hash(payload.password),
        role="patient"
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    count = db.query(PatientProfile).count() + 1001
    profile = PatientProfile(
        patient_code=f"RT-{count}",
        user_id=new_user.user_id,
        assigned_doctor_id=doctor.user_id,
        age=payload.age,
        contact=payload.contact,
        clinical_summary=payload.clinical_summary
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)

    return {"message": "Patient registered", "patient_id": profile.patient_id, "patient_code": profile.patient_code}

@router.get("/doctor/patients/{patient_id}")
def get_patient_detail(patient_id: int, doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    prof = db.query(PatientProfile).filter(
        PatientProfile.patient_id == patient_id,
        PatientProfile.assigned_doctor_id == doctor.user_id
    ).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Patient not found or not assigned to you")

    p_user = db.query(User).filter(User.user_id == prof.user_id).first()
    plan = db.query(RehabilitationPlan).filter(
        RehabilitationPlan.patient_id == prof.patient_id
    ).order_by(RehabilitationPlan.plan_id.desc()).first()

    plan_exercises = []
    if plan:
        pes = db.query(PlanExercise).filter(PlanExercise.plan_id == plan.plan_id, PlanExercise.active == True).all()
        for pe in pes:
            plan_exercises.append({
                "plan_exercise_id": pe.plan_exercise_id,
                "exercise_id": pe.exercise_id,
                "exercise_name": pe.exercise.exercise_name,
                "category": pe.exercise.category,
                "video_path": pe.exercise.video_path,
                "sets": pe.sets,
                "reps": pe.reps,
                "duration_sec": pe.duration_sec,
                "daily_frequency": pe.daily_frequency,
                "schedule": pe.schedule,
                "assessment_enabled": pe.assessment_enabled
            })

    # Assessments & Progression Data
    assessments = db.query(Assessment).filter(
        Assessment.patient_id == prof.patient_id
    ).order_by(Assessment.assessment_id.asc()).all()

    assessment_history = []
    for a in assessments:
        a_exs = db.query(AssessmentExercise).filter(AssessmentExercise.assessment_id == a.assessment_id).all()
        a_fbs = db.query(AssessmentFeedback).filter(AssessmentFeedback.assessment_id == a.assessment_id).all()
        assessment_history.append({
            "assessment_id": a.assessment_id,
            "assessment_date": a.assessment_date,
            "tracking_quality": a.tracking_quality,
            "notes": a.notes,
            "exercises": [
                {
                    "exercise_id": ae.exercise_id,
                    "exercise_name": ae.exercise.exercise_name if ae.exercise else ae.exercise_id,
                    "reps_recorded": ae.reps_recorded,
                    "measurement_summary": ae.measurement_summary,
                    "movement_trace": ae.movement_trace
                } for ae in a_exs
            ],
            "feedback": [
                {
                    "exercise_id": fb.exercise_id,
                    "discomfort_level": fb.discomfort_level,
                    "discomfort_location": fb.discomfort_location,
                    "difficulty": fb.difficulty,
                    "comments": fb.comments
                } for fb in a_fbs
            ]
        })

    # Daily sessions grouped by date
    sessions = db.query(DailySession).filter(DailySession.patient_id == prof.patient_id).all()
    completed_s = sum(1 for s in sessions if s.completion_status == "Completed")
    adherence = round((completed_s / len(sessions)) * 100) if sessions else 0

    notes = db.query(DoctorNote).filter(DoctorNote.patient_id == prof.patient_id).order_by(DoctorNote.note_id.desc()).all()
    history = db.query(PlanHistory).filter(PlanHistory.plan_id == plan.plan_id).order_by(PlanHistory.history_id.desc()).all() if plan else []

    return {
        "patient": {
            "patient_id": prof.patient_id,
            "patient_code": prof.patient_code,
            "name": p_user.name,
            "email": p_user.email,
            "age": prof.age,
            "contact": prof.contact,
            "clinical_summary": prof.clinical_summary
        },
        "plan": {
            "plan_id": plan.plan_id,
            "condition_category": plan.condition_category,
            "affected_region": plan.affected_region,
            "affected_side": plan.affected_side,
            "restrictions": plan.restrictions,
            "goals": plan.goals,
            "notes": plan.notes,
            "start_date": plan.start_date,
            "end_date": plan.end_date,
            "assessment_interval": plan.assessment_interval,
            "next_assessment_date": plan.next_assessment_date,
            "status": plan.status,
            "exercises": plan_exercises
        } if plan else None,
        "adherence_rate": adherence,
        "total_sessions": len(sessions),
        "completed_sessions": completed_s,
        "assessments": assessment_history,
        "doctor_notes": [
            {"note_id": n.note_id, "note": n.note, "next_review_date": n.next_review_date, "created_at": str(n.created_at)[:16]}
            for n in notes
        ],
        "plan_history": [
            {"history_id": h.history_id, "change_summary": h.change_summary, "changed_at": str(h.changed_at)[:16]}
            for h in history
        ]
    }

@router.post("/doctor/plans")
def create_or_update_plan(payload: CreateOrUpdatePlanRequest, doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    prof = db.query(PatientProfile).filter(
        PatientProfile.patient_id == payload.patient_id,
        PatientProfile.assigned_doctor_id == doctor.user_id
    ).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Patient not found or not assigned to you")

    today = datetime.utcnow().date()
    next_assess = str(today + timedelta(days=payload.assessment_interval))

    existing_plan = db.query(RehabilitationPlan).filter(
        RehabilitationPlan.patient_id == prof.patient_id,
        RehabilitationPlan.status == "Active"
    ).first()

    if existing_plan:
        existing_plan.condition_category = payload.condition_category
        existing_plan.affected_region = payload.affected_region
        existing_plan.affected_side = payload.affected_side
        existing_plan.restrictions = payload.restrictions
        existing_plan.goals = payload.goals
        existing_plan.notes = payload.notes
        existing_plan.start_date = payload.start_date
        existing_plan.end_date = payload.end_date
        existing_plan.assessment_interval = payload.assessment_interval
        existing_plan.next_assessment_date = next_assess
        db.commit()
        plan = existing_plan

        # Deactivate old plan exercises
        db.query(PlanExercise).filter(PlanExercise.plan_id == plan.plan_id).update({"active": False})
        db.commit()
        summary_msg = f"Updated rehabilitation plan ({payload.condition_category}, {len(payload.exercises)} exercises)."
    else:
        plan = RehabilitationPlan(
            patient_id=prof.patient_id,
            doctor_id=doctor.user_id,
            condition_category=payload.condition_category,
            affected_region=payload.affected_region,
            affected_side=payload.affected_side,
            restrictions=payload.restrictions,
            goals=payload.goals,
            notes=payload.notes,
            start_date=payload.start_date,
            end_date=payload.end_date,
            assessment_interval=payload.assessment_interval,
            next_assessment_date=str(today),  # Ready immediately for demo
            status="Active"
        )
        db.add(plan)
        db.commit()
        db.refresh(plan)
        summary_msg = f"Created new rehabilitation plan ({payload.condition_category}, {len(payload.exercises)} exercises)."

    # Add updated plan exercises & generate today's sessions
    today_str = str(today)
    for ex_in in payload.exercises:
        pe = PlanExercise(
            plan_id=plan.plan_id,
            exercise_id=ex_in.exercise_id,
            sets=ex_in.sets,
            reps=ex_in.reps,
            duration_sec=ex_in.duration_sec,
            daily_frequency=ex_in.daily_frequency,
            schedule=ex_in.schedule,
            assessment_enabled=ex_in.assessment_enabled,
            active=True
        )
        db.add(pe)
        db.commit()
        db.refresh(pe)

        slots = ["Morning", "Evening"] if ex_in.daily_frequency >= 2 else ["Morning"]
        for slot in slots:
            db.add(DailySession(
                patient_id=prof.patient_id,
                plan_exercise_id=pe.plan_exercise_id,
                scheduled_date=today_str,
                session_slot=slot,
                completion_status="Pending"
            ))

    db.add(PlanHistory(plan_id=plan.plan_id, changed_by=doctor.user_id, change_summary=summary_msg))
    db.add(Notification(
        user_id=prof.user_id,
        title="Rehabilitation Plan Updated",
        message=f"{doctor.name} updated your {payload.affected_region} exercise schedule.",
        type="plan"
    ))
    db.commit()
    return {"message": "Plan saved successfully", "plan_id": plan.plan_id}

@router.post("/doctor/patients/{patient_id}/notes")
def add_doctor_note(patient_id: int, payload: DoctorNoteRequest, doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    prof = db.query(PatientProfile).filter(
        PatientProfile.patient_id == patient_id,
        PatientProfile.assigned_doctor_id == doctor.user_id
    ).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Patient not found")

    plan = db.query(RehabilitationPlan).filter(RehabilitationPlan.patient_id == prof.patient_id).order_by(RehabilitationPlan.plan_id.desc()).first()
    db.add(DoctorNote(
        patient_id=prof.patient_id,
        plan_id=plan.plan_id if plan else None,
        doctor_id=doctor.user_id,
        note=payload.note,
        next_review_date=payload.next_review_date
    ))
    db.add(Notification(
        user_id=prof.user_id,
        title="New Clinical Note from Your Doctor",
        message=payload.note[:120],
        type="note"
    ))
    db.commit()
    return {"message": "Doctor note added"}

@router.get("/doctor/patients/{patient_id}/export-pdf")
def export_patient_pdf(patient_id: int, doctor: User = Depends(require_doctor), db: Session = Depends(get_db)):
    detail = get_patient_detail(patient_id, doctor, db)
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    y = 750
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, "RehabTrack Clinical Rehabilitation Summary")
    y -= 25
    c.setFont("Helvetica", 11)
    p = detail["patient"]
    c.drawString(50, y, f"Patient: {p['name']} ({p['patient_code']}) | Age: {p['age'] or 'N/A'} | Clinician: {doctor.name}")
    y -= 20
    c.drawString(50, y, f"Adherence Rate: {detail['adherence_rate']}% ({detail['completed_sessions']}/{detail['total_sessions']} sessions)")
    y -= 25
    if detail["plan"]:
        pl = detail["plan"]
        c.setFont("Helvetica-Bold", 12)
        c.drawString(50, y, f"Active Plan: {pl['condition_category']} ({pl['affected_side']} {pl['affected_region']})")
        y -= 18
        c.setFont("Helvetica", 10)
        c.drawString(50, y, f"Goals: {pl['goals']}")
        y -= 16
        c.drawString(50, y, f"Precautions: {pl['restrictions']}")
        y -= 25
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, "Recorded Camera Assessments:")
    y -= 18
    c.setFont("Helvetica", 10)
    for a in detail["assessments"]:
        for ex in a["exercises"]:
            ms = ex["measurement_summary"] or {}
            c.drawString(60, y, f"- {a['assessment_date']}: {ex['exercise_name']} | Reps: {ex['reps_recorded']} | Peak: {ms.get('max_angle', '-')} {ms.get('unit', '')}")
            y -= 16
    c.save()
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={p['patient_code']}_summary.pdf"})

# ---------------- Patient Portal Endpoints ----------------
@router.get("/patient/dashboard")
def patient_dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "patient":
        raise HTTPException(status_code=403, detail="Patient access required")

    prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.user_id).first()
    doctor = db.query(User).filter(User.user_id == prof.assigned_doctor_id).first()
    plan = db.query(RehabilitationPlan).filter(
        RehabilitationPlan.patient_id == prof.patient_id,
        RehabilitationPlan.status == "Active"
    ).order_by(RehabilitationPlan.plan_id.desc()).first()

    today_str = str(datetime.utcnow().date())
    today_sessions = []
    plan_exercises = []

    if plan:
        pes = db.query(PlanExercise).filter(PlanExercise.plan_id == plan.plan_id, PlanExercise.active == True).all()
        pe_map = {pe.plan_exercise_id: pe for pe in pes}
        for pe in pes:
            plan_exercises.append({
                "plan_exercise_id": pe.plan_exercise_id,
                "exercise_id": pe.exercise_id,
                "exercise_name": pe.exercise.exercise_name,
                "category": pe.exercise.category,
                "body_region": pe.exercise.body_region,
                "description": pe.exercise.description,
                "instructions": pe.exercise.instructions,
                "precautions": pe.exercise.precautions,
                "video_path": pe.exercise.video_path,
                "tracking_module_id": pe.exercise.tracking_module_id,
                "sets": pe.sets,
                "reps": pe.reps,
                "daily_frequency": pe.daily_frequency,
                "schedule": pe.schedule,
                "assessment_enabled": pe.assessment_enabled
            })

        raw_today = db.query(DailySession).filter(
            DailySession.patient_id == prof.patient_id,
            DailySession.scheduled_date == today_str
        ).all()
        for s in raw_today:
            pe = pe_map.get(s.plan_exercise_id)
            if pe:
                today_sessions.append({
                    "session_id": s.session_id,
                    "plan_exercise_id": s.plan_exercise_id,
                    "exercise_id": pe.exercise_id,
                    "exercise_name": pe.exercise.exercise_name,
                    "video_path": pe.exercise.video_path,
                    "sets": pe.sets,
                    "reps": pe.reps,
                    "session_slot": s.session_slot,
                    "completion_status": s.completion_status
                })

    all_sessions = db.query(DailySession).filter(DailySession.patient_id == prof.patient_id).all()
    completed_s = sum(1 for s in all_sessions if s.completion_status == "Completed")
    adherence = round((completed_s / len(all_sessions)) * 100) if all_sessions else 0

    assessments = db.query(Assessment).filter(Assessment.patient_id == prof.patient_id).order_by(Assessment.assessment_id.asc()).all()
    assessment_list = []
    for a in assessments:
        a_exs = db.query(AssessmentExercise).filter(AssessmentExercise.assessment_id == a.assessment_id).all()
        a_fbs = db.query(AssessmentFeedback).filter(AssessmentFeedback.assessment_id == a.assessment_id).all()
        assessment_list.append({
            "assessment_id": a.assessment_id,
            "assessment_date": a.assessment_date,
            "exercises": [
                {
                    "exercise_id": ae.exercise_id,
                    "exercise_name": ae.exercise.exercise_name if ae.exercise else ae.exercise_id,
                    "reps_recorded": ae.reps_recorded,
                    "measurement_summary": ae.measurement_summary,
                    "movement_trace": ae.movement_trace
                } for ae in a_exs
            ],
            "feedback": [
                {
                    "discomfort_level": fb.discomfort_level,
                    "difficulty": fb.difficulty,
                    "comments": fb.comments
                } for fb in a_fbs
            ]
        })

    notes = db.query(DoctorNote).filter(DoctorNote.patient_id == prof.patient_id).order_by(DoctorNote.note_id.desc()).all()
    notifs = db.query(Notification).filter(Notification.user_id == current_user.user_id).order_by(Notification.notification_id.desc()).limit(6).all()

    assessment_due = bool(plan and plan.next_assessment_date and plan.next_assessment_date <= today_str)

    return {
        "patient": {
            "patient_id": prof.patient_id,
            "patient_code": prof.patient_code,
            "name": current_user.name,
            "doctor_name": doctor.name if doctor else "Assigned Clinician"
        },
        "plan": {
            "plan_id": plan.plan_id,
            "condition_category": plan.condition_category,
            "affected_region": plan.affected_region,
            "affected_side": plan.affected_side,
            "restrictions": plan.restrictions,
            "goals": plan.goals,
            "notes": plan.notes,
            "start_date": plan.start_date,
            "end_date": plan.end_date,
            "next_assessment_date": plan.next_assessment_date,
            "assessment_due": assessment_due,
            "exercises": plan_exercises
        } if plan else None,
        "today_sessions": today_sessions,
        "adherence_rate": adherence,
        "assessments": assessment_list,
        "doctor_notes": [
            {"note_id": n.note_id, "note": n.note, "next_review_date": n.next_review_date, "created_at": str(n.created_at)[:16]}
            for n in notes
        ],
        "notifications": [
            {"notification_id": nt.notification_id, "title": nt.title, "message": nt.message, "type": nt.type}
            for nt in notifs
        ]
    }

@router.post("/patient/sessions/toggle")
def toggle_daily_session(payload: SessionToggleRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.user_id).first()
    session_obj = db.query(DailySession).filter(
        DailySession.session_id == payload.session_id,
        DailySession.patient_id == prof.patient_id
    ).first()
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")

    session_obj.completion_status = payload.completion_status
    session_obj.completion_timestamp = datetime.utcnow() if payload.completion_status == "Completed" else None
    db.commit()
    return {"message": "Session updated", "completion_status": session_obj.completion_status}

@router.post("/patient/assessments")
def submit_assessment(payload: SubmitAssessmentRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.user_id).first()
    plan = db.query(RehabilitationPlan).filter(
        RehabilitationPlan.patient_id == prof.patient_id,
        RehabilitationPlan.status == "Active"
    ).order_by(RehabilitationPlan.plan_id.desc()).first()
    if not plan:
        raise HTTPException(status_code=400, detail="No active plan found")

    today = datetime.utcnow().date()
    assess = Assessment(
        patient_id=prof.patient_id,
        plan_id=plan.plan_id,
        assessment_date=str(today),
        status="Completed",
        tracking_quality=payload.tracking_quality,
        notes=payload.notes
    )
    db.add(assess)
    db.commit()
    db.refresh(assess)

    for ex_sub in payload.exercises:
        db.add(AssessmentExercise(
            assessment_id=assess.assessment_id,
            exercise_id=ex_sub.exercise_id,
            reps_recorded=ex_sub.reps_recorded,
            measurement_summary={
                "max_angle": ex_sub.max_angle,
                "avg_angle": ex_sub.avg_angle,
                "unit": ex_sub.unit,
                "metric_label": ex_sub.metric_label
            },
            movement_trace=ex_sub.movement_trace,
            tracking_status="Completed"
        ))
        db.add(AssessmentFeedback(
            assessment_id=assess.assessment_id,
            exercise_id=ex_sub.exercise_id,
            discomfort_level=ex_sub.discomfort_level,
            discomfort_location=ex_sub.discomfort_location,
            difficulty=ex_sub.difficulty,
            comments=ex_sub.comments
        ))

    plan.next_assessment_date = str(today + timedelta(days=plan.assessment_interval))
    db.add(Notification(
        user_id=prof.assigned_doctor_id,
        title=f"New Assessment Submitted by {current_user.name}",
        message=f"{current_user.name} ({prof.patient_code}) completed a camera movement assessment.",
        type="assessment"
    ))
    db.commit()
    return {"message": "Assessment recorded", "assessment_id": assess.assessment_id}