"""Health risk prediction helpers for explainable single-check-in scoring."""

from typing import Dict, List

RISK_LABELS = ["Low", "Medium", "High"]


def assess_input_quality(heart_rate: int, sleep: float, activity: int) -> Dict:
    """Classify whether a reading looks clinically usable or should be interpreted carefully."""
    notes: List[str] = []
    status = "good"

    if heart_rate >= 130:
        notes.append("Heart rate is very high and should be rechecked after rest if symptoms are absent.")
        status = "review"
    elif heart_rate <= 45:
        notes.append("Heart rate is unusually low; confirm the measurement quality and symptoms.")
        status = "review"

    if sleep <= 2:
        notes.append("Sleep duration is extremely low and can heavily affect the prediction.")
        status = "review"
    elif sleep >= 12:
        notes.append("Sleep duration is unusually high and may reflect illness or reporting error.")
        status = "review"

    if activity == 0:
        notes.append("Zero activity may be expected during illness, but repeated inactivity should be monitored.")
        status = "review" if status == "good" else status
    elif activity > 240:
        notes.append("Activity is unusually high for a single daily check-in and may indicate entry error.")
        status = "review"

    if not notes:
        notes.append("Input values are within a usable range for risk scoring.")

    return {"status": status, "notes": notes}


def build_prediction_explanation(heart_rate: int, sleep: float, activity: int, risk_level: str) -> Dict:
    """Translate model features into a clinically readable explanation."""
    risk_factors: List[str] = []
    protective_factors: List[str] = []
    recommendations: List[str] = []

    if heart_rate > 100:
      risk_factors.append(f"Heart rate is elevated at {heart_rate} bpm.")
      recommendations.append("Repeat the heart-rate reading after resting and monitor for persistent elevation.")
    elif heart_rate < 60:
      risk_factors.append(f"Heart rate is low at {heart_rate} bpm.")
      recommendations.append("Review symptoms such as dizziness, fatigue, or faintness if low heart rate persists.")
    else:
      protective_factors.append(f"Heart rate is in a stable range at {heart_rate} bpm.")

    if sleep < 4:
      risk_factors.append(f"Sleep duration of {sleep} hours is critically low.")
      recommendations.append("Prioritize urgent sleep recovery and watch for repeated short-sleep nights.")
    elif sleep < 6:
      risk_factors.append(f"Sleep duration of {sleep} hours is below the recommended recovery range.")
      recommendations.append("Aim for a longer recovery window before the next check-in.")
    else:
      protective_factors.append(f"Sleep duration of {sleep} hours supports better recovery.")

    if activity < 15:
      risk_factors.append(f"Activity is low at {activity} minutes and may reflect reduced functional reserve.")
      recommendations.append("Encourage light activity or mobility if clinically appropriate.")
    elif activity < 30:
      risk_factors.append(f"Activity is modest at {activity} minutes and should be monitored alongside symptoms.")
      recommendations.append("Gradually increase activity if tolerated and safe.")
    else:
      protective_factors.append(f"Activity level of {activity} minutes is a positive signal.")

    if not recommendations:
        recommendations.append("Continue the current routine and keep logging consistently.")

    if risk_level == "High":
        summary = "The model identified a high-risk combination of vitals that should be reviewed promptly."
    elif risk_level == "Medium":
        summary = "The model identified moderate deviations that need monitoring and follow-up."
    else:
        summary = "The model did not detect an immediate concern in this check-in."

    return {
        "summary": summary,
        "riskFactors": risk_factors,
        "protectiveFactors": protective_factors,
        "recommendations": recommendations,
    }
