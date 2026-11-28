from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from app.models.models import (
    User, PatientProfile, ExerciseLibrary, RehabilitationPlan,
    PlanExercise, DailySession, Assessment, AssessmentExercise,
    AssessmentFeedback, DoctorNote, Notification
)
from app.security.auth import get_password_hash

EXERCISES_DATA = [
    # --- HAND & WRIST (4) ---
    {
        "exercise_id": "hand_1",
        "exercise_name": "Finger Tendon Glides",
        "category": "Hand & Wrist Rehabilitation",
        "body_region": "Hand & Fingers",
        "difficulty": "Beginner",
        "description": "Sequential finger flexion from straight hand to hook fist and full fist to promote smooth flexor tendon gliding.",
        "instructions": "1. Rest your forearm upright on a table with palm facing sideways.\n2. Start with all fingers straight.\n3. Bend only the top two finger joints into a hook fist.\n4. Curl into a gentle full fist, pause 2 seconds, and straighten smoothly.",
        "video_path": "/videos/hand_1.mp4",
        "tracking_supported": True,
        "tracking_module_id": "hand_tendon_glide",
        "precautions": "Move gently without forcing into sharp pain or stiffness."
    },
    {
        "exercise_id": "hand_2",
        "exercise_name": "Thumb-to-Finger Opposition",
        "category": "Hand & Wrist Rehabilitation",
        "body_region": "Hand & Thumb",
        "difficulty": "Beginner",
        "description": "Precision pinch movement touching the thumb tip sequentially to each fingertip to restore fine motor control.",
        "instructions": "1. Hold your hand open with palm facing the camera.\n2. Touch your thumb tip to your index fingertip to form a round 'O'.\n3. Open your hand fully, then repeat with your middle, ring, and pinky fingers.",
        "video_path": "/videos/hand_2.mp4",
        "tracking_supported": True,
        "tracking_module_id": "hand_opposition",
        "precautions": "Keep movements slow and controlled; stop if thumb base pain increases."
    },
    {
        "exercise_id": "hand_3",
        "exercise_name": "Seated Wrist Flexion & Extension",
        "category": "Hand & Wrist Rehabilitation",
        "body_region": "Wrist",
        "difficulty": "Beginner",
        "description": "Supported sagittal wrist mobility drill lifting and lowering the hand over the edge of a table.",
        "instructions": "1. Rest your forearm flat on a table with your wrist hanging over the edge, palm down.\n2. Slowly lift the back of your hand upward.\n3. Hold for 2 seconds, then lower smoothly downward.",
        "video_path": "/videos/hand_3.mp4",
        "tracking_supported": True,
        "tracking_module_id": "wrist_flex_ext",
        "precautions": "Keep your forearm resting flat on the table; do not lift your elbow."
    },
    {
        "exercise_id": "hand_4",
        "exercise_name": "Finger Spread (Abduction)",
        "category": "Hand & Wrist Rehabilitation",
        "body_region": "Hand & Fingers",
        "difficulty": "Beginner",
        "description": "Active finger abduction strengthening intrinsic hand muscles and web-space flexibility.",
        "instructions": "1. Place your palm flat on a clean tabletop.\n2. Slowly spread all five fingers as wide apart as comfortable.\n3. Hold for 2 seconds, then bring fingers smoothly back together.",
        "video_path": "/videos/hand_4.mp4",
        "tracking_supported": True,
        "tracking_module_id": "hand_abduction",
        "precautions": "Avoid pressing downward forcefully against the table."
    },

    # --- SHOULDER (4) ---
    {
        "exercise_id": "shld_1",
        "exercise_name": "Seated Front Arm Raises",
        "category": "Shoulder Rehabilitation",
        "body_region": "Shoulder",
        "difficulty": "Beginner",
        "description": "Controlled forward shoulder flexion in a seated posture to rebuild anterior deltoid and scapular elevation.",
        "instructions": "1. Sit tall on an armless chair with arms at your sides and thumbs pointing forward.\n2. Slowly raise your affected arm straight forward up to shoulder height.\n3. Pause 2 seconds at the top and lower with control.",
        "video_path": "/videos/shld_1.mp4",
        "tracking_supported": True,
        "tracking_module_id": "shoulder_flexion",
        "precautions": "Do not shrug your shoulder toward your ear or lean backward."
    },
    {
        "exercise_id": "shld_2",
        "exercise_name": "Lateral Arm Abduction",
        "category": "Shoulder Rehabilitation",
        "body_region": "Shoulder",
        "difficulty": "Intermediate",
        "description": "Side-plane arm elevation improving glenohumeral abduction range of motion.",
        "instructions": "1. Sit upright facing the camera with arms relaxed at your sides.\n2. Slowly raise your straight arm out to the side toward shoulder level.\n3. Hold briefly and lower smoothly back to your side.",
        "video_path": "/videos/shld_2.mp4",
        "tracking_supported": True,
        "tracking_module_id": "shoulder_abduction",
        "precautions": "Stay within your doctor's prescribed angle limit; stop if pinching occurs."
    },
    {
        "exercise_id": "shld_3",
        "exercise_name": "Elbow-Bent External Rotation",
        "category": "Shoulder Rehabilitation",
        "body_region": "Rotator Cuff",
        "difficulty": "Intermediate",
        "description": "Targeted rotator cuff mobility exercise rotating the forearm outward while keeping the elbow tucked.",
        "instructions": "1. Sit upright with your elbow bent at 90 degrees and tucked close to your ribs.\n2. Slowly rotate your forearm outward to the side without letting your elbow drift away.\n3. Return smoothly to the starting center position.",
        "video_path": "/videos/shld_3.mp4",
        "tracking_supported": True,
        "tracking_module_id": "shoulder_ext_rotation",
        "precautions": "Keep your elbow pinned gently beside your torso throughout."
    },
    {
        "exercise_id": "shld_4",
        "exercise_name": "Shoulder Blade Squeezes",
        "category": "Shoulder Rehabilitation",
        "body_region": "Upper Back & Scapula",
        "difficulty": "Beginner",
        "description": "Postural scapular retraction strengthening mid-back stabilizers to offload the shoulder joint.",
        "instructions": "1. Sit tall with shoulders relaxed and down.\n2. Gently draw both shoulder blades backward and together.\n3. Hold the squeeze for 3 seconds, then relax smoothly.",
        "video_path": "/videos/shld_4.mp4",
        "tracking_supported": True,
        "tracking_module_id": "scapular_retraction",
        "precautions": "Keep your neck relaxed and avoid lifting your shoulders upward."
    },

    # --- KNEE (4) ---
    {
        "exercise_id": "knee_1",
        "exercise_name": "Seated Knee Extension",
        "category": "Knee Rehabilitation",
        "body_region": "Knee",
        "difficulty": "Beginner",
        "description": "Open-chain quadriceps strengthening straightening the knee from a seated 90-degree position.",
        "instructions": "1. Sit upright on a sturdy chair with your back supported and feet flat.\n2. Slowly straighten your affected knee until your lower leg is nearly horizontal.\n3. Hold for 2 seconds, then lower your foot smoothly back down.",
        "video_path": "/videos/knee_1.mp4",
        "tracking_supported": True,
        "tracking_module_id": "knee_extension",
        "precautions": "Keep your thigh resting flat on the chair; avoid jerking at full extension."
    },
    {
        "exercise_id": "knee_2",
        "exercise_name": "Seated Heel Slides",
        "category": "Knee Rehabilitation",
        "body_region": "Knee",
        "difficulty": "Beginner",
        "description": "Gentle active knee flexion sliding the heel backward along the floor to restore joint bending.",
        "instructions": "1. Sit near the front edge of a chair with your leg extended forward and heel on the floor.\n2. Slowly slide your heel backward toward the chair as far as comfortable.\n3. Slide your heel forward again to the starting position.",
        "video_path": "/videos/knee_2.mp4",
        "tracking_supported": True,
        "tracking_module_id": "heel_slides",
        "precautions": "Slide only to mild stretch; never force the knee past sharp discomfort."
    },
    {
        "exercise_id": "knee_3",
        "exercise_name": "Chair Sit-to-Stand",
        "category": "Knee Rehabilitation",
        "body_region": "Knee & Hip",
        "difficulty": "Intermediate",
        "description": "Functional closed-chain lower-limb exercise building coordinated quadriceps and gluteal control.",
        "instructions": "1. Sit on a sturdy armless chair with feet shoulder-width apart.\n2. Lean slightly forward and push through both heels to stand fully upright.\n3. Pause, then slowly lower yourself back onto the chair.",
        "video_path": "/videos/knee_3.mp4",
        "tracking_supported": True,
        "tracking_module_id": "sit_to_stand",
        "precautions": "Ensure the chair is stable against a wall and knees stay aligned over toes."
    },
    {
        "exercise_id": "knee_4",
        "exercise_name": "Standing Mini Knee Bends",
        "category": "Knee Rehabilitation",
        "body_region": "Knee",
        "difficulty": "Intermediate",
        "description": "Supported shallow partial squats (0–45 degrees) for controlled weight-bearing knee stability.",
        "instructions": "1. Stand tall facing the back of a sturdy chair, resting fingertips lightly for balance.\n2. Slowly bend both knees slightly while keeping your chest upright and heels down.\n3. Straighten smoothly back to standing.",
        "video_path": "/videos/knee_4.mp4",
        "tracking_supported": True,
        "tracking_module_id": "mini_knee_bend",
        "precautions": "Keep knee bend shallow within clinician-approved range; stop if joint catches."
    },
]

def seed_database(db: Session):
    if db.query(User).first():
        return

    today = datetime.utcnow().date()

    # 1. Seed 12 Exercises
    for ex in EXERCISES_DATA:
        db.add(ExerciseLibrary(**ex))
    db.commit()

    # 2. Seed 3 Clinician / Orthopedician Accounts
    doctors_spec = [
        {"key": "vikram", "name": "Dr. Vikram Rao", "email": "vikram@rehabtrack.in"},
        {"key": "meera", "name": "Dr. Meera Kulkarni", "email": "meera@rehabtrack.in"},
        {"key": "arjun", "name": "Dr. Arjun Hegde", "email": "arjun@rehabtrack.in"},
    ]
    doctor_map = {}
    for d in doctors_spec:
        doc_user = User(
            name=d["name"],
            email=d["email"],
            password_hash=get_password_hash("doctor123"),
            role="doctor"
        )
        db.add(doc_user)
        db.commit()
        db.refresh(doc_user)
        doctor_map[d["key"]] = doc_user

    # 3. Seed 6 Patients (2 assigned per doctor so each doctor sees ONLY their patients)
    patients_spec = [
        # --- Dr. Vikram Rao's Patients ---
        {
            "doctor_key": "vikram",
            "name": "Rahul Sharma",
            "email": "rahul@rehabtrack.in",
            "code": "RT-1001",
            "age": 32,
            "contact": "+91 98450 11223",
            "summary": "Post-arthroscopic right knee meniscus rehab (Week 3). Cleared for seated extension and heel slides.",
            "category": "Knee Rehabilitation",
            "region": "Knee",
            "side": "Right",
            "restrictions": "Avoid deep squats beyond 60° flexion or high-impact twisting.",
            "goals": "Restore smooth seated knee extension toward 170° and pain-free daily stair walking.",
            "exercises": ["knee_1", "knee_2"],
            "past_angles": [132, 145]
        },
        {
            "doctor_key": "vikram",
            "name": "Sneha Deshmukh",
            "email": "sneha@rehabtrack.in",
            "code": "RT-1002",
            "age": 29,
            "contact": "+91 98450 22334",
            "summary": "Early-stage ACL strengthening protocol (Left Knee). Focus on chair sit-to-stand symmetry.",
            "category": "Knee Rehabilitation",
            "region": "Knee",
            "side": "Left",
            "restrictions": "No jumping, pivoting, or single-leg squats.",
            "goals": "Controlled sit-to-stand without valgus knee collapse.",
            "exercises": ["knee_3", "knee_4"],
            "past_angles": [125, 138]
        },
        # --- Dr. Meera Kulkarni's Patients ---
        {
            "doctor_key": "meera",
            "name": "Ananya Nair",
            "email": "ananya@rehabtrack.in",
            "code": "RT-2001",
            "age": 41,
            "contact": "+91 98450 44556",
            "summary": "Right rotator cuff tendinopathy & adhesive capsulitis recovery. Building pain-free elevation.",
            "category": "Shoulder Rehabilitation",
            "region": "Shoulder",
            "side": "Right",
            "restrictions": "Keep elevation below 130° if anterior pinch is felt.",
            "goals": "Improve controlled front and lateral arm raise symmetry.",
            "exercises": ["shld_1", "shld_2"],
            "past_angles": [98, 114]
        },
        {
            "doctor_key": "meera",
            "name": "Rohan Joshi",
            "email": "rohan@rehabtrack.in",
            "code": "RT-2002",
            "age": 36,
            "contact": "+91 98450 55667",
            "summary": "Post-clavicle strain scapular & external rotation conditioning (Left Shoulder).",
            "category": "Shoulder Rehabilitation",
            "region": "Shoulder",
            "side": "Left",
            "restrictions": "Keep elbow tucked beside torso during external rotation.",
            "goals": "Restore rotator cuff stability and posture.",
            "exercises": ["shld_3", "shld_4"],
            "past_angles": [40, 52]
        },
        # --- Dr. Arjun Hegde's Patients ---
        {
            "doctor_key": "arjun",
            "name": "Karthik Menon",
            "email": "karthik@rehabtrack.in",
            "code": "RT-3001",
            "age": 27,
            "contact": "+91 98450 77889",
            "summary": "Post-cast distal radius & flexor tendon stiffness recovery (Left Hand).",
            "category": "Hand & Wrist Rehabilitation",
            "region": "Hand & Wrist",
            "side": "Left",
            "restrictions": "No heavy gripping or resistance bands during week 2.",
            "goals": "Restore full tendon glide excursion and thumb-to-pinky opposition.",
            "exercises": ["hand_1", "hand_2", "hand_3"],
            "past_angles": [52, 64]
        },
        {
            "doctor_key": "arjun",
            "name": "Priya Subramanian",
            "email": "priya@rehabtrack.in",
            "code": "RT-3002",
            "age": 34,
            "contact": "+91 98450 88990",
            "summary": "Post-carpal tunnel release intrinsic hand mobility & wrist extension recovery (Right Hand).",
            "category": "Hand & Wrist Rehabilitation",
            "region": "Hand & Wrist",
            "side": "Right",
            "restrictions": "Avoid prolonged weight-bearing on an extended wrist.",
            "goals": "Full finger spread abduction and smooth wrist extension.",
            "exercises": ["hand_3", "hand_4"],
            "past_angles": [48, 61]
        }
    ]

    for p in patients_spec:
        assigned_doc = doctor_map[p["doctor_key"]]

        p_user = User(
            name=p["name"],
            email=p["email"],
            password_hash=get_password_hash("patient123"),
            role="patient"
        )
        db.add(p_user)
        db.commit()
        db.refresh(p_user)

        profile = PatientProfile(
            patient_code=p["code"],
            user_id=p_user.user_id,
            assigned_doctor_id=assigned_doc.user_id,
            age=p["age"],
            contact=p["contact"],
            clinical_summary=p["summary"]
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)

        plan = RehabilitationPlan(
            patient_id=profile.patient_id,
            doctor_id=assigned_doc.user_id,
            condition_category=p["category"],
            affected_region=p["region"],
            affected_side=p["side"],
            restrictions=p["restrictions"],
            goals=p["goals"],
            notes="Perform morning and evening sessions at a slow, steady tempo.",
            start_date=str(today - timedelta(days=10)),
            end_date=str(today + timedelta(days=20)),
            assessment_interval=3,
            next_assessment_date=str(today),
            status="Active"
        )
        db.add(plan)
        db.commit()
        db.refresh(plan)

        plan_ex_objs = []
        for ex_id in p["exercises"]:
            pe = PlanExercise(
                plan_id=plan.plan_id,
                exercise_id=ex_id,
                sets=2,
                reps=8,
                daily_frequency=2,
                schedule="Morning & Evening",
                assessment_enabled=True,
                active=True
            )
            db.add(pe)
            db.commit()
            db.refresh(pe)
            plan_ex_objs.append(pe)

        for d_offset in range(5, 0, -1):
            day_str = str(today - timedelta(days=d_offset))
            for slot in ["Morning", "Evening"]:
                status_val = "Completed" if not (d_offset == 3 and slot == "Evening") else "Not Reported"
                for pe in plan_ex_objs:
                    db.add(DailySession(
                        patient_id=profile.patient_id,
                        plan_exercise_id=pe.plan_exercise_id,
                        scheduled_date=day_str,
                        session_slot=slot,
                        completion_status=status_val,
                        completion_timestamp=datetime.utcnow() - timedelta(days=d_offset) if status_val == "Completed" else None
                    ))

        for slot, st in [("Morning", "Completed"), ("Evening", "Pending")]:
            for pe in plan_ex_objs:
                db.add(DailySession(
                    patient_id=profile.patient_id,
                    plan_exercise_id=pe.plan_exercise_id,
                    scheduled_date=str(today),
                    session_slot=slot,
                    completion_status=st,
                    completion_timestamp=datetime.utcnow() if st == "Completed" else None
                ))

        for a_idx, angle_val in enumerate(p["past_angles"]):
            a_date = str(today - timedelta(days=(6 - a_idx * 3)))
            assess = Assessment(
                patient_id=profile.patient_id,
                plan_id=plan.plan_id,
                assessment_date=a_date,
                status="Completed",
                tracking_quality="Good",
                notes="Scheduled interval check-in."
            )
            db.add(assess)
            db.commit()
            db.refresh(assess)

            primary_ex_id = p["exercises"][0]
            db.add(AssessmentExercise(
                assessment_id=assess.assessment_id,
                exercise_id=primary_ex_id,
                reps_recorded=8,
                measurement_summary={
                    "max_angle": angle_val,
                    "avg_angle": angle_val - 6,
                    "unit": "deg",
                    "metric_label": "Peak Range of Motion"
                },
                movement_trace=[95, 110, angle_val - 4, 96, 115, angle_val, 95],
                tracking_status="Completed"
            ))

            db.add(AssessmentFeedback(
                assessment_id=assess.assessment_id,
                exercise_id=primary_ex_id,
                discomfort_level="Mild discomfort" if a_idx == 0 else "No discomfort",
                discomfort_location=p["region"] if a_idx == 0 else "None",
                difficulty="Moderate" if a_idx == 0 else "Easy",
                comments="Felt stiff at first, smoother by the second set." if a_idx == 0 else "Much easier today."
            ))

        db.add(DoctorNote(
            patient_id=profile.patient_id,
            plan_id=plan.plan_id,
            doctor_id=assigned_doc.user_id,
            note="Baseline plan initiated. Focus on smooth tempo and avoid compensating with torso.",
            next_review_date=str(today + timedelta(days=3))
        ))

        db.add(Notification(
            user_id=p_user.user_id,
            title="Scheduled Movement Assessment Due Today",
            message=f"Your periodic {p['region']} camera assessment is ready in your portal.",
            type="assessment"
        ))

    db.commit()