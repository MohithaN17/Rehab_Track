import { FilesetResolver, PoseLandmarker, HandLandmarker } from "@mediapipe/tasks-vision";

let poseLandmarker = null;
let handLandmarker = null;

export async function initVisionModels() {
  if (!poseLandmarker || !handLandmarker) {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    if (!poseLandmarker) {
      poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    }

    if (!handLandmarker) {
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 1,
      });
    }
  }
  return { poseLandmarker, handLandmarker };
}

// Compute 2D joint angle in degrees (A - B - C)
export function calcAngle(a, b, c) {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) angle = 360.0 - angle;
  return Math.round(angle);
}

// Distance helper for hand opposition / spread
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Modular per-exercise tracking evaluator.
 * Returns { detected, metricValue, unit, metricLabel, stage, repCompleted, guidance, landmarks, isHand }
 */
export function evaluateExerciseFrame(exerciseId, side, poseRes, handRes, prevStage) {
  const isHandExercise = exerciseId.startsWith("hand_");
  const isLeft = (side || "Right").toLowerCase() === "left";

  if (isHandExercise) {
    const hands = handRes?.landmarks;
    if (!hands || hands.length === 0) {
      return {
        detected: false,
        metricValue: 0,
        unit: "deg",
        metricLabel: "Finger / Wrist Angle",
        stage: prevStage,
        repCompleted: false,
        guidance: "Hold your hand clearly inside the frame",
        landmarks: null,
        isHand: true,
      };
    }

    const lm = hands[0];
    // Hand Landmarks: 0=Wrist, 4=ThumbTip, 5=IndexMCP, 6=IndexPIP, 8=IndexTip, 9=MiddleMCP, 12=MiddleTip, 20=PinkyTip
    if (exerciseId === "hand_1") {
      // Finger Tendon Glides: Index PIP curl angle (straight ~175 deg -> flexed ~65 deg)
      const angle = calcAngle(lm[5], lm[6], lm[8]);
      let stage = prevStage;
      let repCompleted = false;
      if (angle > 150) stage = "open";
      if (angle < 95 && stage === "open") {
        stage = "flexed";
        repCompleted = true;
      }
      return {
        detected: true,
        metricValue: angle,
        unit: "deg",
        metricLabel: "Finger Flexion Angle",
        stage,
        repCompleted,
        guidance: angle < 95 ? "Good curl — now straighten smoothly" : "Curl fingers into a smooth fist",
        landmarks: lm,
        isHand: true,
      };
    }

    if (exerciseId === "hand_2") {
      // Thumb-to-Finger Opposition: normalized distance between thumb tip (4) and index/middle tip (8/12)
      const palmScale = Math.max(dist(lm[0], lm[9]), 0.05);
      const pinchRatio = Math.min(dist(lm[4], lm[8]), dist(lm[4], lm[12])) / palmScale;
      const opennessDeg = Math.min(100, Math.round((1 - Math.min(pinchRatio, 1)) * 100));
      let stage = prevStage;
      let repCompleted = false;
      if (pinchRatio > 0.55) stage = "open";
      if (pinchRatio < 0.25 && stage === "open") {
        stage = "pinched";
        repCompleted = true;
      }
      return {
        detected: true,
        metricValue: opennessDeg,
        unit: "%",
        metricLabel: "Opposition Precision",
        stage,
        repCompleted,
        guidance: pinchRatio < 0.25 ? "Pinch registered — open hand" : "Touch thumb tip to fingertip",
        landmarks: lm,
        isHand: true,
      };
    }

    if (exerciseId === "hand_4") {
      // Finger Spread (Abduction): angle between Index Tip (8) - Wrist (0) - Pinky Tip (20)
      const spreadAngle = calcAngle(lm[8], lm[0], lm[20]);
      let stage = prevStage;
      let repCompleted = false;
      if (spreadAngle < 24) stage = "together";
      if (spreadAngle > 38 && stage === "together") {
        stage = "spread";
        repCompleted = true;
      }
      return {
        detected: true,
        metricValue: spreadAngle,
        unit: "deg",
        metricLabel: "Finger Spread Angle",
        stage,
        repCompleted,
        guidance: spreadAngle > 38 ? "Full spread held — relax fingers" : "Spread all fingers wide apart",
        landmarks: lm,
        isHand: true,
      };
    }

    // hand_3: Wrist Flexion/Extension (angle between Middle MCP 9 - Wrist 0 - vertical reference)
    const wristRef = { x: lm[0].x, y: lm[0].y - 0.2 };
    const wristAngle = calcAngle(wristRef, lm[0], lm[9]);
    let stage = prevStage;
    let repCompleted = false;
    if (wristAngle < 25) stage = "neutral";
    if (wristAngle > 45 && stage === "neutral") {
      stage = "extended";
      repCompleted = true;
    }
    return {
      detected: true,
      metricValue: wristAngle,
      unit: "deg",
      metricLabel: "Wrist Excursion Angle",
      stage,
      repCompleted,
      guidance: "Lift and lower hand smoothly at the wrist",
      landmarks: lm,
      isHand: true,
    };
  }

  // --- POSE LANDMARKER (SHOULDER & KNEE) ---
  const poses = poseRes?.landmarks;
  if (!poses || poses.length === 0) {
    return {
      detected: false,
      metricValue: 0,
      unit: "deg",
      metricLabel: "Joint Angle",
      stage: prevStage,
      repCompleted: false,
      guidance: "Step back so your full upper/lower body is visible",
      landmarks: null,
      isHand: false,
    };
  }

  const lm = poses[0];
  // Pose indices: Left(11 shoulder, 13 elbow, 15 wrist, 23 hip, 25 knee, 27 ankle)
  //               Right(12 shoulder, 14 elbow, 16 wrist, 24 hip, 26 knee, 28 ankle)
  const shoulder = isLeft ? lm[11] : lm[12];
  const elbow = isLeft ? lm[13] : lm[14];
  const wrist = isLeft ? lm[15] : lm[16];
  const hip = isLeft ? lm[23] : lm[24];
  const knee = isLeft ? lm[25] : lm[26];
  const ankle = isLeft ? lm[27] : lm[28];

  // SHOULDER EXERCISES
  if (exerciseId.startsWith("shld_")) {
    if (exerciseId === "shld_3") {
      // Elbow-bent external rotation: angle between Shoulder - Elbow - Wrist
      const rotAngle = calcAngle(shoulder, elbow, wrist);
      let stage = prevStage;
      let repCompleted = false;
      if (rotAngle < 75) stage = "inward";
      if (rotAngle > 105 && stage === "inward") {
        stage = "outward";
        repCompleted = true;
      }
      return {
        detected: true,
        metricValue: rotAngle,
        unit: "deg",
        metricLabel: "External Rotation Angle",
        stage,
        repCompleted,
        guidance: "Keep elbow tucked and rotate forearm outward",
        landmarks: lm,
        isHand: false,
      };
    }

    if (exerciseId === "shld_4") {
      // Shoulder Blade Squeezes: shoulder span ratio normalized by hip span
      const shoulderWidth = dist(lm[11], lm[12]);
      const retractionScore = Math.min(100, Math.max(20, Math.round((1 - shoulderWidth) * 120)));
      let stage = prevStage;
      let repCompleted = false;
      if (retractionScore < 72) stage = "relaxed";
      if (retractionScore >= 78 && stage === "relaxed") {
        stage = "squeezed";
        repCompleted = true;
      }
      return {
        detected: true,
        metricValue: retractionScore,
        unit: "%",
        metricLabel: "Scapular Retraction",
        stage,
        repCompleted,
        guidance: "Draw shoulder blades smoothly together",
        landmarks: lm,
        isHand: false,
      };
    }

    // shld_1 (Front Raises) & shld_2 (Lateral Abduction): Hip - Shoulder - Elbow angle
    const elevAngle = calcAngle(hip, shoulder, elbow);
    let stage = prevStage;
    let repCompleted = false;
    if (elevAngle < 35) stage = "down";
    if (elevAngle > 80 && stage === "down") {
      stage = "up";
      repCompleted = true;
    }
    return {
      detected: true,
      metricValue: elevAngle,
      unit: "deg",
      metricLabel: "Shoulder Elevation Angle",
      stage,
      repCompleted,
      guidance: elevAngle > 80 ? "Good elevation — lower slowly" : "Raise arm smoothly toward shoulder height",
      landmarks: lm,
      isHand: false,
    };
  }

  // KNEE EXERCISES (knee_1, knee_2, knee_3, knee_4): Hip - Knee - Ankle angle
  const kneeAngle = calcAngle(hip, knee, ankle);
  let stage = prevStage;
  let repCompleted = false;

  if (exerciseId === "knee_1" || exerciseId === "knee_3") {
    // Seated Knee Extension / Sit-to-Stand: starts bent (~90-105 deg) -> extends straight (>155 deg)
    if (kneeAngle < 115) stage = "bent";
    if (kneeAngle > 152 && stage === "bent") {
      stage = "extended";
      repCompleted = true;
    }
    return {
      detected: true,
      metricValue: kneeAngle,
      unit: "deg",
      metricLabel: "Knee Extension Angle",
      stage,
      repCompleted,
      guidance: kneeAngle > 152 ? "Full extension reached — lower smoothly" : "Straighten knee smoothly",
      landmarks: lm,
      isHand: false,
    };
  } else {
    // knee_2 (Heel Slides) & knee_4 (Mini Knee Bends): starts extended (>150 deg) -> bends (<125 deg)
    if (kneeAngle > 148) stage = "straight";
    if (kneeAngle < 125 && stage === "straight") {
      stage = "flexed";
      repCompleted = true;
    }
    return {
      detected: true,
      metricValue: kneeAngle,
      unit: "deg",
      metricLabel: "Knee Flexion Angle",
      stage,
      repCompleted,
      guidance: kneeAngle < 125 ? "Target bend reached — return slowly" : "Bend knee smoothly within comfort",
      landmarks: lm,
      isHand: false,
    };
  }
}