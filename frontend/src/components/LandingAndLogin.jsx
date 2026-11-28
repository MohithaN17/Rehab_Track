import React, { useState } from "react";
import { Activity, Stethoscope, UserCheck, ShieldCheck, Video, Camera, ArrowRight, Lock, Mail } from "lucide-react";
import { apiRequest, setSession } from "../api";

const DEMO_ACCOUNTS = {
  doctor: [
    { label: "Dr. Vikram Rao (Knee Specialist)", email: "vikram@rehabtrack.in", pass: "doctor123" },
    { label: "Dr. Meera Kulkarni (Shoulder Specialist)", email: "meera@rehabtrack.in", pass: "doctor123" },
    { label: "Dr. Arjun Hegde (Hand & Wrist Specialist)", email: "arjun@rehabtrack.in", pass: "doctor123" },
  ],
  patient: [
    { label: "Rahul Sharma (Knee — Dr. Vikram)", email: "rahul@rehabtrack.in", pass: "patient123" },
    { label: "Ananya Nair (Shoulder — Dr. Meera)", email: "ananya@rehabtrack.in", pass: "patient123" },
    { label: "Karthik Menon (Hand & Wrist — Dr. Arjun)", email: "karthik@rehabtrack.in", pass: "patient123" },
  ],
};

export default function LandingAndLogin({ onLoginSuccess }) {
  const [selectedRole, setSelectedRole] = useState(null); // null | "doctor" | "patient"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const openPortalLogin = (role) => {
    setSelectedRole(role);
    setError("");
    const defaultDemo = DEMO_ACCOUNTS[role][0];
    setEmail(defaultDemo.email);
    setPassword(defaultDemo.pass);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, expected_role: selectedRole }),
      });
      setSession(data.access_token, data.user);
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Clinical Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shadow-sm">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">RehabTrack</span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                Clinical Recovery Platform
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => openPortalLogin("patient")}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-teal-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              Patient Portal
            </button>
            <button
              onClick={() => openPortalLogin("doctor")}
              className="px-4 py-2 text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 rounded-lg shadow-sm transition cursor-pointer"
            >
              Doctor Portal
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-12 w-full">
        {!selectedRole ? (
          <>
            {/* Hero Section */}
            <div className="grid lg:grid-cols-12 gap-10 items-center py-6">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Doctor-Supervised Orthopedic &amp; Physiotherapy Continuity
                </div>

                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                  Structured Home Rehabilitation,{" "}
                  <span className="text-teal-700">Guided &amp; Monitored Clinically.</span>
                </h1>

                <p className="text-lg text-slate-600 leading-relaxed max-w-2xl">
                  RehabTrack bridges the recovery gap between hospital visits. Clinicians prescribe tailored exercise protocols, while patients follow reference demonstrations, log daily adherence, and complete periodic camera-assisted range-of-motion check-ins.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <button
                    onClick={() => openPortalLogin("doctor")}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-teal-700 text-white font-semibold hover:bg-teal-800 shadow-sm transition cursor-pointer"
                  >
                    <Stethoscope className="w-5 h-5" />
                    Enter Doctor Portal
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => openPortalLogin("patient")}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white text-slate-800 font-semibold border border-slate-300 hover:border-teal-600 hover:text-teal-700 shadow-sm transition cursor-pointer"
                  >
                    <UserCheck className="w-5 h-5" />
                    Enter Patient Portal
                  </button>
                </div>
              </div>

              {/* Right Workflow Card */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Three-Stage Clinical Recovery Loop
                </h2>

                <div className="flex gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 font-bold text-sm">
                    1
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">Clinician-Assigned Protocol</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Orthopedicians select region-specific exercises (Hand &amp; Wrist, Shoulder, or Knee), set dosage, and define safety limits.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 font-bold text-sm">
                    2
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">Video-Guided Daily Practice</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Patients follow physiotherapist reference videos and check off daily morning/evening sessions without camera fatigue.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 font-bold text-sm">
                    3
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">Periodic Vision Assessment &amp; Review</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Scheduled webcam landmark tracking records joint angles, rep counts, and patient comfort for clinician review.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Feature Pillars */}
            <div className="grid md:grid-cols-3 gap-6 mt-10">
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <Video className="w-6 h-6 text-teal-700 mb-3" />
                <h3 className="font-bold text-slate-900 text-sm">12 Curated Clinical Modules</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Dedicated exercise library covering Hand &amp; Wrist, Shoulder, and Knee recovery with instructional demonstrations.
                </p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <Camera className="w-6 h-6 text-sky-700 mb-3" />
                <h3 className="font-bold text-slate-900 text-sm">Browser-Based Landmark Tracking</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Real-time MediaPipe Pose and Hand landmark geometry runs locally in the browser—no external sensors required.
                </p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <ShieldCheck className="w-6 h-6 text-emerald-700 mb-3" />
                <h3 className="font-bold text-slate-900 text-sm">Doctor-in-the-Loop Governance</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  All rehabilitation dosage changes and progression decisions remain strictly under licensed clinician control.
                </p>
              </div>
            </div>
          </>
        ) : (
          /* Role-Specific Login Card */
          <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 mt-4">
            <button
              onClick={() => setSelectedRole(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 mb-4 inline-block cursor-pointer"
            >
              ← Back to Overview
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${selectedRole === "doctor" ? "bg-teal-700 text-white" : "bg-sky-700 text-white"}`}>
                {selectedRole === "doctor" ? <Stethoscope className="w-6 h-6" /> : <UserCheck className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {selectedRole === "doctor" ? "Clinician / Doctor Sign In" : "Patient Recovery Sign In"}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedRole === "doctor"
                    ? "Access your assigned patient caseload and clinical plans"
                    : "Access your prescribed daily plan and assessment check-ins"}
                </p>
              </div>
            </div>

            {/* Role Switch Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg mb-5">
              <button
                type="button"
                onClick={() => openPortalLogin("doctor")}
                className={`py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${selectedRole === "doctor" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
              >
                Doctor Login
              </button>
              <button
                type="button"
                onClick={() => openPortalLogin("patient")}
                className={`py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${selectedRole === "patient" ? "bg-white text-sky-800 shadow-xs" : "text-slate-600"}`}
              >
                Patient Login
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                    placeholder="name@rehabtrack.in"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-2.5 rounded-lg text-sm font-semibold text-white transition cursor-pointer ${selectedRole === "doctor" ? "bg-teal-700 hover:bg-teal-800" : "bg-sky-700 hover:bg-sky-800"}`}
              >
                {loading ? "Signing in..." : `Sign In to ${selectedRole === "doctor" ? "Doctor" : "Patient"} Portal`}
              </button>
            </form>

            {/* Quick Demo Selector */}
            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Quick Demo Accounts (Click to Autofill)
              </p>
              <div className="space-y-1.5">
                {DEMO_ACCOUNTS[selectedRole].map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError("");
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-teal-500 hover:bg-teal-50/40 text-xs flex items-center justify-between transition cursor-pointer"
                  >
                    <span className="font-medium text-slate-800">{acc.label}</span>
                    <span className="text-slate-400 font-mono text-[11px]">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-500">
        RehabTrack Clinical Decision-Support &amp; Continuity System • Software-Only Webcam Rehabilitation Platform
      </footer>
    </div>
  );
}