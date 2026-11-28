import React, { useEffect, useState } from "react";
import {
  Activity, Users, ClipboardList, CalendarClock, Plus, ArrowLeft,
  FileDown, CheckCircle2, AlertCircle, Play, Save, LogOut, Stethoscope
} from "lucide-react";
import { apiRequest, downloadPatientPdf } from "../api";

export default function DoctorPortal({ user, onLogout }) {
  const [dashboard, setDashboard] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [patientDetail, setPatientDetail] = useState(null);
  const [activeTab, setActiveTab] = useState("patients"); // patients | library
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [showPlanEditor, setShowPlanEditor] = useState(false);
  const [previewVideo, setPreviewVideo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Add patient form
  const [newPatient, setNewPatient] = useState({
    name: "", email: "", password: "patient123", age: 30, contact: "", clinical_summary: ""
  });

  // Plan editor state
  const [planForm, setPlanForm] = useState({
    condition_category: "Knee Rehabilitation",
    affected_region: "Knee",
    affected_side: "Right",
    restrictions: "",
    goals: "",
    notes: "",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
    assessment_interval: 3,
    exercises: []
  });

  // Doctor note state
  const [noteText, setNoteText] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [dashData, exData] = await Promise.all([
        apiRequest("/doctor/dashboard"),
        apiRequest("/exercises"),
      ]);
      setDashboard(dashData);
      setExercises(exData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openPatientDetail = async (patientId) => {
    setSelectedPatientId(patientId);
    setShowPlanEditor(false);
    try {
      const detail = await apiRequest(`/doctor/patients/${patientId}`);
      setPatientDetail(detail);
      if (detail.plan) {
        setPlanForm({
          condition_category: detail.plan.condition_category,
          affected_region: detail.plan.affected_region,
          affected_side: detail.plan.affected_side,
          restrictions: detail.plan.restrictions || "",
          goals: detail.plan.goals || "",
          notes: detail.plan.notes || "",
          start_date: detail.plan.start_date,
          end_date: detail.plan.end_date,
          assessment_interval: detail.plan.assessment_interval,
          exercises: detail.plan.exercises.map((e) => ({
            exercise_id: e.exercise_id,
            sets: e.sets,
            reps: e.reps,
            daily_frequency: e.daily_frequency,
            schedule: e.schedule,
            assessment_enabled: e.assessment_enabled,
          })),
        });
      } else {
        setPlanForm({
          condition_category: "Knee Rehabilitation",
          affected_region: "Knee",
          affected_side: "Right",
          restrictions: "",
          goals: "",
          notes: "",
          start_date: new Date().toISOString().slice(0, 10),
          end_date: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
          assessment_interval: 3,
          exercises: [],
        });
      }
    } catch (err) {
      alert(err.message);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleCreatePatient = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/doctor/patients", {
        method: "POST",
        body: JSON.stringify({ ...newPatient, age: Number(newPatient.age) || null }),
      });
      setShowAddPatient(false);
      setNewPatient({ name: "", email: "", password: "patient123", age: 30, contact: "", clinical_summary: "" });
      await loadDashboard();
      openPatientDetail(res.patient_id);
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleExerciseInPlan = (exId) => {
    const exists = planForm.exercises.find((e) => e.exercise_id === exId);
    if (exists) {
      setPlanForm({
        ...planForm,
        exercises: planForm.exercises.filter((e) => e.exercise_id !== exId),
      });
    } else {
      setPlanForm({
        ...planForm,
        exercises: [
          ...planForm.exercises,
          { exercise_id: exId, sets: 2, reps: 8, daily_frequency: 2, schedule: "Morning & Evening", assessment_enabled: true },
        ],
      });
    }
  };

  const updateExerciseParam = (exId, field, value) => {
    setPlanForm({
      ...planForm,
      exercises: planForm.exercises.map((e) => (e.exercise_id === exId ? { ...e, [field]: value } : e)),
    });
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    if (planForm.exercises.length === 0) {
      alert("Please select at least one exercise for the rehabilitation plan.");
      return;
    }
    try {
      await apiRequest("/doctor/plans", {
        method: "POST",
        body: JSON.stringify({
          patient_id: selectedPatientId,
          ...planForm,
          assessment_interval: Number(planForm.assessment_interval),
        }),
      });
      setShowPlanEditor(false);
      await openPatientDetail(selectedPatientId);
      await loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    try {
      await apiRequest(`/doctor/patients/${selectedPatientId}/notes`, {
        method: "POST",
        body: JSON.stringify({ note: noteText, next_review_date: nextReviewDate || null }),
      });
      setNoteText("");
      setNextReviewDate("");
      await openPatientDetail(selectedPatientId);
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading || !dashboard) {
    return <div className="min-h-screen flex items-center justify-center text-slate-600 text-sm">Loading clinician workspace...</div>;
  }

  const filteredExercises = categoryFilter === "All"
    ? exercises
    : exercises.filter((ex) => ex.category === categoryFilter);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900">RehabTrack</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-medium">
                Clinician Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg">
              <Stethoscope className="w-4 h-4 text-teal-700" />
              <span className="font-semibold">{dashboard.doctor_name}</span>
            </div>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-rose-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full">
        {/* Patient Detail View */}
        {selectedPatientId && patientDetail ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                onClick={() => { setSelectedPatientId(null); setPatientDetail(null); }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to My Patients
              </button>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => downloadPatientPdf(selectedPatientId, `${patientDetail.patient.patient_code}_Summary.pdf`)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-teal-700" />
                  Export Clinical PDF
                </button>
                <button
                  onClick={() => setShowPlanEditor(!showPlanEditor)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4" />
                  {showPlanEditor ? "Cancel Plan Edit" : patientDetail.plan ? "Edit Rehabilitation Plan" : "Assign Rehabilitation Plan"}
                </button>
              </div>
            </div>

            {/* Patient Header Summary */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 grid md:grid-cols-4 gap-6">
              <div className="md:col-span-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {patientDetail.patient.patient_code}
                  </span>
                  <h1 className="text-xl font-bold text-slate-900">{patientDetail.patient.name}</h1>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Age: {patientDetail.patient.age || "N/A"} • Email: {patientDetail.patient.email} • {patientDetail.patient.contact}
                </p>
                <p className="text-sm text-slate-700 mt-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                  {patientDetail.patient.clinical_summary || "No clinical summary entered."}
                </p>
              </div>

              <div className="bg-teal-50/60 border border-teal-100 rounded-xl p-4 flex flex-col justify-center">
                <span className="text-xs font-semibold text-teal-800">Daily Adherence Rate</span>
                <span className="text-3xl font-bold text-teal-900 mt-1">{patientDetail.adherence_rate}%</span>
                <span className="text-xs text-teal-700 mt-1">
                  {patientDetail.completed_sessions} of {patientDetail.total_sessions} sessions logged
                </span>
              </div>

              <div className="bg-sky-50/60 border border-sky-100 rounded-xl p-4 flex flex-col justify-center">
                <span className="text-xs font-semibold text-sky-800">Camera Assessments</span>
                <span className="text-3xl font-bold text-sky-900 mt-1">{patientDetail.assessments.length}</span>
                <span className="text-xs text-sky-700 mt-1">
                  Next due: {patientDetail.plan?.next_assessment_date || "Not scheduled"}
                </span>
              </div>
            </div>

            {/* Plan Builder / Editor Form */}
            {showPlanEditor && (
              <form onSubmit={handleSavePlan} className="bg-white rounded-xl border-2 border-teal-600 p-6 space-y-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">Configure Clinician Rehabilitation Plan</h2>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Condition Category</label>
                    <select
                      value={planForm.condition_category}
                      onChange={(e) => {
                        const cat = e.target.value;
                        const reg = cat.includes("Hand") ? "Hand & Wrist" : cat.includes("Shoulder") ? "Shoulder" : "Knee";
                        setPlanForm({ ...planForm, condition_category: cat, affected_region: reg });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option>Knee Rehabilitation</option>
                      <option>Shoulder Rehabilitation</option>
                      <option>Hand &amp; Wrist Rehabilitation</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Affected Side</label>
                    <select
                      value={planForm.affected_side}
                      onChange={(e) => setPlanForm({ ...planForm, affected_side: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option>Right</option>
                      <option>Left</option>
                      <option>Bilateral</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Assessment Interval (Days)</label>
                    <input
                      type="number"
                      min="1"
                      max="14"
                      value={planForm.assessment_interval}
                      onChange={(e) => setPlanForm({ ...planForm, assessment_interval: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Recovery Goals</label>
                    <input
                      type="text"
                      value={planForm.goals}
                      onChange={(e) => setPlanForm({ ...planForm, goals: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      placeholder="e.g., Restore pain-free flexion to 120°"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Precautions / Restrictions</label>
                    <input
                      type="text"
                      value={planForm.restrictions}
                      onChange={(e) => setPlanForm({ ...planForm, restrictions: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      placeholder="e.g., Stop if sharp joint pain occurs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Select Exercises &amp; Prescribe Dosage ({planForm.exercises.length} selected)
                  </label>
                  <div className="grid md:grid-cols-2 gap-3 max-h-80 overflow-y-auto p-1">
                    {exercises.map((ex) => {
                      const picked = planForm.exercises.find((p) => p.exercise_id === ex.exercise_id);
                      return (
                        <div
                          key={ex.exercise_id}
                          className={`p-3 rounded-lg border transition ${picked ? "border-teal-600 bg-teal-50/40" : "border-slate-200 bg-white"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!picked}
                                onChange={() => toggleExerciseInPlan(ex.exercise_id)}
                                className="mt-1 accent-teal-700"
                              />
                              <div>
                                <div className="text-sm font-semibold text-slate-900">{ex.exercise_name}</div>
                                <div className="text-[11px] text-slate-500">{ex.category}</div>
                              </div>
                            </label>
                          </div>

                          {picked && (
                            <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-teal-200/70 text-xs">
                              <div>
                                <span className="text-[10px] text-slate-500 block">Sets</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="5"
                                  value={picked.sets}
                                  onChange={(e) => updateExerciseParam(ex.exercise_id, "sets", Number(e.target.value))}
                                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                                />
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-500 block">Reps</span>
                                <input
                                  type="number"
                                  min="3"
                                  max="25"
                                  value={picked.reps}
                                  onChange={(e) => updateExerciseParam(ex.exercise_id, "reps", Number(e.target.value))}
                                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                                />
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-500 block">Daily Freq</span>
                                <select
                                  value={picked.daily_frequency}
                                  onChange={(e) => updateExerciseParam(ex.exercise_id, "daily_frequency", Number(e.target.value))}
                                  className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white"
                                >
                                  <option value={1}>1x / day</option>
                                  <option value={2}>2x / day</option>
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    Save &amp; Publish Plan to Patient
                  </button>
                </div>
              </form>
            )}

            {/* Active Plan + Assessment History Grid */}
            <div className="grid lg:grid-cols-12 gap-6">
              {/* Left 6 Cols: Active Prescribed Exercises */}
              <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Active Prescribed Protocol</h2>
                {patientDetail.plan ? (
                  <>
                    <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3.5 rounded-lg border border-slate-100">
                      <div><strong>Region:</strong> {patientDetail.plan.affected_side} {patientDetail.plan.affected_region} ({patientDetail.plan.condition_category})</div>
                      <div><strong>Goals:</strong> {patientDetail.plan.goals}</div>
                      <div><strong>Precautions:</strong> {patientDetail.plan.restrictions}</div>
                    </div>

                    <div className="space-y-3">
                      {patientDetail.plan.exercises.map((ex) => (
                        <div key={ex.plan_exercise_id} className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-sm text-slate-900">{ex.exercise_name}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {ex.sets} sets × {ex.reps} reps • {ex.schedule}
                            </div>
                          </div>
                          <button
                            onClick={() => setPreviewVideo(ex)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-teal-50 text-xs font-medium text-slate-700 hover:text-teal-800 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Video
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">No active rehabilitation plan yet. Click "Assign Rehabilitation Plan" above.</p>
                )}

                {/* Doctor Notes Section */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Clinician Follow-Up Notes</h3>
                  <form onSubmit={handleAddNote} className="space-y-2">
                    <textarea
                      rows="2"
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add clinical observation or guidance for patient..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="date"
                        value={nextReviewDate}
                        onChange={(e) => setNextReviewDate(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg text-slate-600"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        Post Note
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {patientDetail.doctor_notes.map((n) => (
                      <div key={n.note_id} className="p-3 rounded-lg bg-amber-50/60 border border-amber-200/70 text-xs">
                        <p className="text-slate-800">{n.note}</p>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Logged: {n.created_at} {n.next_review_date ? `• Next Review: ${n.next_review_date}` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 6 Cols: Recorded Camera Assessments & Discomfort Feedback */}
              <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Camera Movement Assessment History</h2>

                {patientDetail.assessments.length === 0 ? (
                  <p className="text-sm text-slate-500">No camera assessments submitted yet.</p>
                ) : (
                  <div className="space-y-4">
                    {[...patientDetail.assessments].reverse().map((assess) => (
                      <div key={assess.assessment_id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">
                            Assessment #{assess.assessment_id} — {assess.assessment_date}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Tracking: {assess.tracking_quality}
                          </span>
                        </div>

                        {assess.exercises.map((ae, i) => (
                          <div key={i} className="bg-white p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between">
                            <div>
                              <div className="font-semibold text-slate-900">{ae.exercise_name}</div>
                              <div className="text-slate-500 mt-0.5">
                                Reps Recorded: <strong>{ae.reps_recorded}</strong> • Avg: <strong>{ae.measurement_summary?.avg_angle}{ae.measurement_summary?.unit}</strong>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] text-slate-400 block">Peak Metric</span>
                              <span className="text-base font-bold text-teal-700">
                                {ae.measurement_summary?.max_angle}{ae.measurement_summary?.unit}
                              </span>
                            </div>
                          </div>
                        ))}

                        {assess.feedback.map((fb, idx) => (
                          <div key={idx} className="text-xs text-slate-600 flex flex-wrap gap-2 items-center pt-1">
                            <span className={`px-2 py-0.5 rounded font-medium ${fb.discomfort_level === "No discomfort" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                              {fb.discomfort_level}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                              Difficulty: {fb.difficulty}
                            </span>
                            {fb.comments && <span className="italic text-slate-500">"{fb.comments}"</span>}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Main Doctor Caseload Dashboard */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Welcome, {dashboard.doctor_name}</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing only patients assigned under your clinical supervision
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-1 flex">
                  <button
                    onClick={() => setActiveTab("patients")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${activeTab === "patients" ? "bg-teal-700 text-white" : "text-slate-600"}`}
                  >
                    My Patients ({dashboard.patients.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("library")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${activeTab === "library" ? "bg-teal-700 text-white" : "text-slate-600"}`}
                  >
                    Exercise Library (12)
                  </button>
                </div>

                <button
                  onClick={() => setShowAddPatient(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Register New Patient
                </button>
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Assigned Patients</span>
                  <Users className="w-4 h-4 text-teal-700" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">{dashboard.summary.total_patients}</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Active Rehab Plans</span>
                  <ClipboardList className="w-4 h-4 text-sky-700" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">{dashboard.summary.active_plans}</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Assessments Due Today</span>
                  <CalendarClock className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">{dashboard.summary.assessments_due}</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Mean Caseload Adherence</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-2">{dashboard.summary.avg_adherence}%</div>
              </div>
            </div>

            {activeTab === "patients" ? (
              /* Assigned Patients Table */
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">Patient</th>
                        <th className="py-3.5 px-5">Condition &amp; Side</th>
                        <th className="py-3.5 px-5">Adherence</th>
                        <th className="py-3.5 px-5">Last Assessment</th>
                        <th className="py-3.5 px-5">Next Scheduled</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {dashboard.patients.map((p) => (
                        <tr key={p.patient_id} className="hover:bg-slate-50/80 transition">
                          <td className="py-4 px-5">
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-xs text-slate-500 font-mono">{p.patient_code} • {p.email}</div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-medium text-slate-800">{p.condition_category}</div>
                            <div className="text-xs text-slate-500">{p.affected_side} {p.affected_region}</div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-2">
                              <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-teal-600 rounded-full" style={{ width: `${p.adherence_rate}%` }} />
                              </div>
                              <span className="text-xs font-semibold text-slate-700">{p.adherence_rate}%</span>
                            </div>
                          </td>
                          <td className="py-4 px-5 text-xs text-slate-600">{p.last_assessment_date}</td>
                          <td className="py-4 px-5 text-xs font-medium text-teal-800">{p.next_assessment_date}</td>
                          <td className="py-4 px-5 text-right">
                            <button
                              onClick={() => openPatientDetail(p.patient_id)}
                              className="px-3.5 py-1.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-700 hover:text-white text-xs font-semibold transition cursor-pointer"
                            >
                              Open Clinical Chart
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* 12-Exercise Clinical Library */
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {["All", "Hand & Wrist Rehabilitation", "Shoulder Rehabilitation", "Knee Rehabilitation"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${categoryFilter === cat ? "bg-teal-700 text-white border-teal-700" : "bg-white text-slate-700 border-slate-200"}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredExercises.map((ex) => (
                    <div key={ex.exercise_id} className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
                      <div className="bg-slate-900 aspect-video relative">
                        <video
                          src={`${ex.video_path}#t=1.0`}
                          preload="metadata"
                          muted
                          className="w-full h-full object-cover"
                        />
                        <button
                          onClick={() => setPreviewVideo(ex)}
                          className="absolute inset-0 bg-black/30 hover:bg-black/40 flex items-center justify-center text-white transition cursor-pointer"
                        >
                          <span className="w-11 h-11 rounded-full bg-teal-600/95 flex items-center justify-center shadow">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </span>
                        </button>
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <span className="text-[11px] font-semibold text-teal-700">{ex.category}</span>
                          <h3 className="font-bold text-slate-900 text-sm mt-0.5">{ex.exercise_name}</h3>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ex.description}</p>
                        </div>
                        <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded border border-amber-200/60 flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{ex.precautions}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Register New Patient Modal */}
      {showAddPatient && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Register New Patient Under {dashboard.doctor_name}</h2>
            <form onSubmit={handleCreatePatient} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={newPatient.name}
                  onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="e.g., Arjun Mehta"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Login ID)</label>
                  <input
                    type="email"
                    required
                    value={newPatient.email}
                    onChange={(e) => setNewPatient({ ...newPatient, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="patient@rehabtrack.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
                  <input
                    type="number"
                    value={newPatient.age}
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Diagnosis / Summary</label>
                <textarea
                  rows="2"
                  value={newPatient.clinical_summary}
                  onChange={(e) => setNewPatient({ ...newPatient, clinical_summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="e.g., Right shoulder impingement recovery — phase 1 mobility"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPatient(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  Create &amp; Assign Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Preview Modal */}
      {previewVideo && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">{previewVideo.exercise_name}</h3>
              <button onClick={() => setPreviewVideo(null)} className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer">
                Close ✕
              </button>
            </div>
            <video src={previewVideo.video_path} controls autoPlay loop className="w-full bg-black max-h-96" />
          </div>
        </div>
      )}
    </div>
  );
}