import React, { useEffect, useState } from "react";
import {
  Activity, CheckCircle2, Circle, Camera, Play, Calendar,
  FileText, Bell, LogOut, ShieldAlert, TrendingUp
} from "lucide-react";
import { apiRequest } from "../api";
import CameraAssessment from "./CameraAssessment";

export default function PatientPortal({ user, onLogout }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inAssessment, setInAssessment] = useState(false);
  const [activeVideoEx, setActiveVideoEx] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/patient/dashboard");
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleToggleSession = async (session) => {
    const nextStatus = session.completion_status === "Completed" ? "Pending" : "Completed";
    try {
      await apiRequest("/patient/sessions/toggle", {
        method: "POST",
        body: JSON.stringify({ session_id: session.session_id, completion_status: nextStatus }),
      });
      await loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading || !data) {
    return <div className="min-h-screen flex items-center justify-center text-slate-600 text-sm">Loading your recovery plan...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-700 text-white flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900">RehabTrack</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                Patient Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline text-xs font-medium text-slate-600">
              {data.patient.name} ({data.patient.patient_code})
            </span>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-8 w-full space-y-6">
        {inAssessment && data.plan ? (
          <CameraAssessment
            plan={data.plan}
            previousAssessments={data.assessments}
            onComplete={() => {
              setInAssessment(false);
              loadDashboard();
            }}
            onCancel={() => setInAssessment(false)}
          />
        ) : (
          <>
            {/* Top Welcome & Scheduled Assessment Banner */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-6">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-sky-700">
                  Supervised by {data.patient.doctor_name}
                </span>
                <h1 className="text-2xl font-bold text-slate-900">Hello, {data.patient.name}</h1>
                {data.plan ? (
                  <p className="text-xs text-slate-600">
                    Active Protocol: <strong>{data.plan.condition_category}</strong> ({data.plan.affected_side} {data.plan.affected_region}) • Adherence: <strong>{data.adherence_rate}%</strong>
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Your clinician has not published an active plan yet.</p>
                )}
              </div>

              {data.plan && (
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setInAssessment(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                    Start Scheduled Camera Assessment
                  </button>
                </div>
              )}
            </div>

            {data.plan && (
              <div className="grid lg:grid-cols-12 gap-6">
                {/* Left 7 Cols: Today's Daily Exercise Checklist (No Camera Needed) */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Today's Guided Home Practice</h2>
                        <p className="text-xs text-slate-500">
                          Watch the demonstration video, perform your sets, and mark each session complete.
                        </p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-800">
                        Daily Log
                      </span>
                    </div>

                    {data.plan.restrictions && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span><strong>Doctor's Safety Precaution:</strong> {data.plan.restrictions}</span>
                      </div>
                    )}

                    <div className="space-y-3">
                      {data.today_sessions.map((sess) => {
                        const done = sess.completion_status === "Completed";
                        return (
                          <div
                            key={sess.session_id}
                            className={`p-4 rounded-xl border transition flex items-center justify-between gap-3 ${done ? "bg-emerald-50/40 border-emerald-200" : "bg-white border-slate-200"}`}
                          >
                            <button
                              onClick={() => handleToggleSession(sess)}
                              className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                            >
                              {done ? (
                                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                              ) : (
                                <Circle className="w-6 h-6 text-slate-300 hover:text-sky-600 shrink-0" />
                              )}
                              <div>
                                <div className={`font-semibold text-sm ${done ? "line-through text-slate-500" : "text-slate-900"}`}>
                                  {sess.exercise_name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  <span className="font-medium text-sky-700">{sess.session_slot} Session</span> • {sess.sets} sets × {sess.reps} reps
                                </div>
                              </div>
                            </button>

                            <button
                              onClick={() => setActiveVideoEx(data.plan.exercises.find((e) => e.exercise_id === sess.exercise_id))}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-100 text-xs font-semibold text-slate-700 hover:text-sky-900 transition cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Demo
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Assessment Progress Comparison */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-teal-700" />
                      <h2 className="text-base font-bold text-slate-900">Your Assessment Progress History</h2>
                    </div>

                    {data.assessments.length === 0 ? (
                      <p className="text-xs text-slate-500">No camera assessments completed yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {[...data.assessments].reverse().map((a) => (
                          <div key={a.assessment_id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
                            <div className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-teal-700" />
                              {a.assessment_date}
                            </div>
                            <div className="grid sm:grid-cols-2 gap-2">
                              {a.exercises.map((ex, i) => (
                                <div key={i} className="bg-white p-2.5 rounded-lg border border-slate-200 text-xs flex justify-between items-center">
                                  <span className="font-medium text-slate-800">{ex.exercise_name}</span>
                                  <span className="font-bold text-teal-700">
                                    {ex.measurement_summary?.max_angle}{ex.measurement_summary?.unit} ({ex.reps_recorded} reps)
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right 5 Cols: Clinician Notes & Notifications */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-teal-700" />
                      <h2 className="text-base font-bold text-slate-900">Notes from {data.patient.doctor_name}</h2>
                    </div>

                    {data.doctor_notes.length === 0 ? (
                      <p className="text-xs text-slate-500">No clinician notes yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {data.doctor_notes.map((n) => (
                          <div key={n.note_id} className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-100 text-xs space-y-1">
                            <p className="text-slate-800 leading-relaxed">{n.note}</p>
                            <div className="text-[11px] text-slate-500">
                              {n.created_at} {n.next_review_date ? `• Next Check-in: ${n.next_review_date}` : ""}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-sky-700" />
                      <h2 className="text-base font-bold text-slate-900">Reminders &amp; Updates</h2>
                    </div>
                    <div className="space-y-2">
                      {data.notifications.map((nt) => (
                        <div key={nt.notification_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                          <div className="font-semibold text-slate-900">{nt.title}</div>
                          <p className="text-slate-600 mt-0.5">{nt.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Instructional Exercise Video Modal */}
      {activeVideoEx && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{activeVideoEx.exercise_name}</h3>
                <span className="text-[11px] text-slate-500">{activeVideoEx.category}</span>
              </div>
              <button
                onClick={() => setActiveVideoEx(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <video src={activeVideoEx.video_path} controls autoPlay loop className="w-full bg-black max-h-80" />
            <div className="p-4 bg-slate-50 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
              <strong className="block text-slate-900 mb-1">Step-by-Step Form Guidance:</strong>
              {activeVideoEx.instructions}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}