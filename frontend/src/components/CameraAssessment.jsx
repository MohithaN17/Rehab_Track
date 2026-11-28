import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, AlertTriangle, ArrowRight, Play, ShieldAlert, Sparkles } from "lucide-react";
import { initVisionModels, evaluateExerciseFrame } from "../visionEngine";
import { apiRequest } from "../api";

export default function CameraAssessment({ plan, previousAssessments, onComplete, onCancel }) {
  const assessmentExercises = plan?.exercises?.filter((e) => e.assessment_enabled) || [];
  const [step, setStep] = useState("setup"); // setup | tracking | feedback | summary
  const [currentIdx, setCurrentIdx] = useState(0);

  // Camera & MediaPipe refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animRef = useRef(null);
  const stageRef = useRef("init");
  const traceRef = useRef([]);
  const maxMetricRef = useRef(0);

  const [cameraReady, setCameraReady] = useState(false);
  const [modelStatus, setModelStatus] = useState("Initializing MediaPipe Vision models...");
  const [liveStats, setLiveStats] = useState({
    detected: false,
    metricValue: 0,
    unit: "deg",
    metricLabel: "Joint Angle",
    reps: 0,
    guidance: "Position yourself in front of the camera",
  });

  // Recorded results per exercise
  const [recordedResults, setRecordedResults] = useState([]);
  const [feedbackForm, setFeedbackForm] = useState({
    discomfort_level: "No discomfort",
    discomfort_location: "None",
    difficulty: "Moderate",
    comments: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const currentEx = assessmentExercises[currentIdx];

  // Start webcam and vision models
  useEffect(() => {
    let active = true;
    async function startCameraAndModels() {
      try {
        await initVisionModels();
        if (!active) return;
        setModelStatus("Vision models ready");

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err) {
        setModelStatus("Camera access blocked or unavailable. Please allow webcam permission.");
      }
    }
    startCameraAndModels();

    return () => {
      active = false;
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Re-attach stream when switching between setup and tracking views
  useEffect(() => {
    if (videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [step, currentIdx]);

  // Real-time landmark detection loop during tracking step
  useEffect(() => {
    if (step !== "tracking" || !cameraReady || !currentEx) return;

    stageRef.current = "init";
    traceRef.current = [];
    maxMetricRef.current = 0;
    setLiveStats({
      detected: false,
      metricValue: 0,
      unit: "deg",
      metricLabel: "Joint Angle",
      reps: 0,
      guidance: "Align in frame and begin your first repetition",
    });

    let lastVideoTime = -1;
    let repCounter = 0;

    async function detectLoop() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        animRef.current = requestAnimationFrame(detectLoop);
        return;
      }

      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const { poseLandmarker, handLandmarker } = await initVisionModels();
        const nowMs = performance.now();

        const isHand = currentEx.exercise_id.startsWith("hand_");
        const poseRes = !isHand ? poseLandmarker.detectForVideo(video, nowMs) : null;
        const handRes = isHand ? handLandmarker.detectForVideo(video, nowMs) : null;

        const evalRes = evaluateExerciseFrame(
          currentEx.exercise_id,
          plan.affected_side,
          poseRes,
          handRes,
          stageRef.current
        );

        stageRef.current = evalRes.stage;
        if (evalRes.detected) {
          if (evalRes.metricValue > maxMetricRef.current) {
            maxMetricRef.current = evalRes.metricValue;
          }
          if (traceRef.current.length < 40 && Math.random() < 0.25) {
            traceRef.current.push(evalRes.metricValue);
          }
          if (evalRes.repCompleted) {
            repCounter += 1;
          }
        }

        setLiveStats({
          detected: evalRes.detected,
          metricValue: evalRes.metricValue,
          unit: evalRes.unit,
          metricLabel: evalRes.metricLabel,
          reps: repCounter,
          guidance: evalRes.guidance,
        });

        // Draw clean landmark points on canvas overlay
        const ctx = canvas.getContext("2d");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (evalRes.landmarks) {
          ctx.fillStyle = "#14b8a6";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          for (const pt of evalRes.landmarks) {
            const x = pt.x * canvas.width;
            const y = pt.y * canvas.height;
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      animRef.current = requestAnimationFrame(detectLoop);
    }

    animRef.current = requestAnimationFrame(detectLoop);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [step, cameraReady, currentIdx]);

  const finishCurrentExercise = () => {
    const trace = traceRef.current.length > 0 ? traceRef.current : [liveStats.metricValue || 90];
    const avgVal = Math.round(trace.reduce((a, b) => a + b, 0) / trace.length);
    const maxVal = maxMetricRef.current || avgVal;

    setRecordedResults([
      ...recordedResults,
      {
        exercise_id: currentEx.exercise_id,
        exercise_name: currentEx.exercise_name,
        reps_recorded: liveStats.reps,
        max_angle: maxVal,
        avg_angle: avgVal,
        unit: liveStats.unit,
        metric_label: liveStats.metricLabel,
        movement_trace: trace,
      },
    ]);

    if (currentIdx + 1 < assessmentExercises.length) {
      setCurrentIdx(currentIdx + 1);
    } else {
      setStep("feedback");
    }
  };

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        tracking_quality: "Good",
        notes: "Completed scheduled webcam movement assessment.",
        exercises: recordedResults.map((r) => ({
          exercise_id: r.exercise_id,
          reps_recorded: r.reps_recorded,
          max_angle: r.max_angle,
          avg_angle: r.avg_angle,
          unit: r.unit,
          metric_label: r.metric_label,
          movement_trace: r.movement_trace,
          discomfort_level: feedbackForm.discomfort_level,
          discomfort_location: feedbackForm.discomfort_location,
          difficulty: feedbackForm.difficulty,
          comments: feedbackForm.comments,
        })),
      };
      await apiRequest("/patient/assessments", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setStep("summary");
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const lastPrevAssessment = previousAssessments?.[previousAssessments.length - 1];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Assessment Header */}
      <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Camera className="w-5 h-5 text-teal-400" />
          <div>
            <h2 className="font-bold text-sm">Scheduled Movement Assessment ({plan.affected_side} {plan.affected_region})</h2>
            <p className="text-[11px] text-slate-300">
              Clinician-prescribed check-in • {assessmentExercises.length} exercises queued
            </p>
          </div>
        </div>
        <button
          onClick={onCancel}
          className="text-xs text-slate-300 hover:text-white px-3 py-1 rounded border border-slate-700 cursor-pointer"
        >
          Exit Assessment
        </button>
      </div>

      {/* STEP 1: Camera Setup & Alignment Check */}
      {step === "setup" && (
        <div className="p-6 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 bg-slate-950 rounded-xl overflow-hidden aspect-video relative flex items-center justify-center">
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
            <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/70 text-white text-xs flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${cameraReady ? "bg-emerald-400" : "bg-amber-400"}`} />
              {modelStatus}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Pre-Assessment Camera Check</h3>
            <ul className="space-y-2.5 text-xs text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <span>Ensure bright, even front lighting with minimal background clutter.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <span>
                  {plan.affected_region.includes("Hand")
                    ? "Position your hand/wrist 40–60 cm from the webcam clearly inside the frame."
                    : "Sit or stand 1.5–2 meters back so your full joint movement is visible."}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span><strong>Safety Precaution:</strong> {plan.restrictions || "Move slowly and stop immediately if sharp pain occurs."}</span>
              </li>
            </ul>

            <button
              disabled={!cameraReady}
              onClick={() => setStep("tracking")}
              className="w-full py-3 rounded-xl bg-teal-700 disabled:bg-slate-300 text-white text-sm font-semibold hover:bg-teal-800 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Start Guided Assessment
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Exercise-by-Exercise Guided Live Tracking */}
      {step === "tracking" && currentEx && (
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-bold text-teal-700 uppercase">
                Exercise {currentIdx + 1} of {assessmentExercises.length}
              </span>
              <h3 className="text-xl font-bold text-slate-900">{currentEx.exercise_name}</h3>
            </div>
            <div className="text-xs bg-slate-100 px-3 py-1.5 rounded-lg font-medium text-slate-700">
              Target Prescription: <strong>{currentEx.sets} sets × {currentEx.reps} reps</strong>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Reference Video Mini-Guide */}
            <div className="lg:col-span-4 space-y-3">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-black">
                <video src={currentEx.video_path} autoPlay loop muted playsInline className="w-full aspect-video object-cover" />
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                <strong className="block text-slate-900 mb-1 flex items-center gap-1">
                  <Play className="w-3.5 h-3.5 text-teal-700" /> Reference Instructions
                </strong>
                {currentEx.instructions}
              </div>
            </div>

            {/* Live Webcam + Landmark Canvas + Metrics */}
            <div className="lg:col-span-8 space-y-4">
              <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video">
                <video ref={videoRef} muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
                <canvas ref={canvasRef} className="absolute inset-0 w-full h-full scale-x-[-1] pointer-events-none" />

                {/* Top Overlay Pill */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${liveStats.detected ? "bg-emerald-600/90 text-white" : "bg-amber-500/90 text-slate-950"}`}>
                    {liveStats.detected ? "Landmarks Locked" : "Searching for Joint Landmarks..."}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-black/75 text-white text-xs font-medium">
                    {liveStats.guidance}
                  </span>
                </div>
              </div>

              {/* Live Numeric Readout Bar */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200">
                  <span className="text-[11px] font-semibold text-teal-800 block">Reps Recorded</span>
                  <span className="text-2xl font-bold text-teal-950">
                    {liveStats.reps} <span className="text-xs font-normal text-teal-700">/ {currentEx.reps}</span>
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
                  <span className="text-[11px] font-semibold text-sky-800 block">{liveStats.metricLabel}</span>
                  <span className="text-2xl font-bold text-sky-950">
                    {liveStats.metricValue}{liveStats.unit}
                  </span>
                </div>
                <button
                  onClick={finishCurrentExercise}
                  className="rounded-xl bg-slate-900 hover:bg-teal-700 text-white font-semibold text-xs px-4 py-3 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {currentIdx + 1 < assessmentExercises.length ? "Save & Next Exercise" : "Complete & Continue"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Post-Exercise Comfort & Discomfort Feedback */}
      {step === "feedback" && (
        <form onSubmit={handleFinalSubmit} className="p-6 max-w-xl mx-auto space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Post-Assessment Comfort &amp; Effort Check</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Your feedback is shared alongside your movement metrics so your doctor can review tolerance safely.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Discomfort / Pain Level</label>
              <select
                value={feedbackForm.discomfort_level}
                onChange={(e) => setFeedbackForm({ ...feedbackForm, discomfort_level: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option>No discomfort</option>
                <option>Mild discomfort</option>
                <option>Moderate pain</option>
                <option>Severe pain (stopped early)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Perceived Difficulty</label>
              <select
                value={feedbackForm.difficulty}
                onChange={(e) => setFeedbackForm({ ...feedbackForm, difficulty: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option>Easy</option>
                <option>Moderate</option>
                <option>Challenging</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes for Your Clinician (Optional)</label>
            <textarea
              rows="3"
              value={feedbackForm.comments}
              onChange={(e) => setFeedbackForm({ ...feedbackForm, comments: e.target.value })}
              placeholder="e.g., Movement felt smoother during the second set..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
          >
            {submitting ? "Saving Assessment..." : "Submit Assessment Report to Doctor"}
          </button>
        </form>
      )}

      {/* STEP 4: Assessment Summary & Previous Session Comparison */}
      {step === "summary" && (
        <div className="p-6 max-w-2xl mx-auto space-y-5">
          <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
            <Sparkles className="w-6 h-6 text-emerald-700 shrink-0" />
            <div>
              <h3 className="font-bold text-emerald-950 text-sm">Assessment Recorded &amp; Sent to Clinician</h3>
              <p className="text-xs text-emerald-800">
                Your movement summary is now visible on your doctor's clinical dashboard.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {recordedResults.map((res, i) => {
              const prevEx = lastPrevAssessment?.exercises?.find((e) => e.exercise_id === res.exercise_id);
              const prevMax = prevEx?.measurement_summary?.max_angle;
              const delta = prevMax != null ? res.max_angle - prevMax : null;

              return (
                <div key={i} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{res.exercise_name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Reps Recorded: <strong>{res.reps_recorded}</strong> • Avg: <strong>{res.avg_angle}{res.unit}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-teal-700">Peak: {res.max_angle}{res.unit}</div>
                    {delta !== null && (
                      <div className={`text-xs font-semibold ${delta >= 0 ? "text-emerald-600" : "text-amber-600"}`}>
                        {delta >= 0 ? `+${delta}${res.unit}` : `${delta}${res.unit}`} vs previous session
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={onComplete}
            className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Return to Patient Dashboard
          </button>
        </div>
      )}
    </div>
  );
}