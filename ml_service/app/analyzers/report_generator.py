"""Report generator with 5-section clinical format and system state detection."""


def generate_report(patient_name: str, symptoms: list, health_data: dict) -> dict:
    """Generate a structured 5-section clinical report."""
    hd = health_data or {}
    from datetime import datetime
    date_str = datetime.now().strftime("%B %d, %Y")

    # Section 1
    patient_info = f"Patient: {patient_name}\nDate: {date_str}\nType: Health Monitoring Assessment"

    # Section 2
    symptoms_str = "\n".join(
        f"{i+1}. {s.capitalize()}" for i, s in enumerate(symptoms)
    )

    # Section 3
    obs = []
    hr = hd.get("heartRate")
    if hr:
        tag = "ELEVATED" if hr > 100 else ("LOW" if hr < 60 else "NORMAL")
        obs.append(f"Heart Rate: {hr} bpm ({tag})")
    bp = hd.get("bloodPressure")
    if bp:
        obs.append(f"Blood Pressure: {bp} mmHg")
    sl = hd.get("sleep")
    if sl is not None:
        tag = "INSUFFICIENT" if sl < 5 else "ADEQUATE"
        obs.append(f"Sleep: {sl} hrs ({tag})")
    act = hd.get("activity")
    if act is not None:
        tag = "SEDENTARY" if act < 15 else "MODERATE"
        obs.append(f"Activity: {act} min ({tag})")

    # Section 4
    risk_flags = []
    if hr and hr > 100:
        risk_flags.append("Elevated heart rate")
    if sl is not None and sl < 4:
        risk_flags.append("Critically insufficient sleep")
    if act is not None and act < 10:
        risk_flags.append("Sedentary lifestyle risk")
    critical_symptoms = ["chest pain", "difficulty breathing", "fainting"]
    for s in symptoms:
        if any(c in s.lower() for c in critical_symptoms):
            risk_flags.append(f"Critical symptom: {s}")

    # Section 5
    recs = []
    if risk_flags:
        recs.append("Consult a physician promptly")
    if hr and hr > 100:
        recs.append("Monitor heart rate; avoid stimulants")
    if sl is not None and sl < 6:
        recs.append("Improve sleep hygiene; target 7-9 hours")
    if act is not None and act < 30:
        recs.append("Increase daily activity to 30+ minutes")
    if not recs:
        recs = ["Continue current practices", "Routine follow-up in 3 months"]

    # Summary
    risk_text = "elevated" if (hr and hr > 100) or (sl and sl < 4) else "within expected parameters"
    summary = (
        f"Patient presents with {', '.join(symptoms)}. "
        f"Risk assessment: {risk_text}. Continued monitoring recommended."
    )

    # System state
    has_critical = any(
        any(c in s.lower() for c in critical_symptoms) for s in symptoms
    )
    if has_critical:
        state = "Emergency"
    elif (hr and hr > 120) or (sl is not None and sl < 3):
        state = "Critical"
    elif (hr and hr > 100) or (sl is not None and sl < 5):
        state = "Warning"
    else:
        state = "Normal"

    return {
        "report": {
            "patientInfo": patient_info,
            "symptoms": symptoms_str,
            "observations": "\n".join(obs) if obs else "No data provided.",
            "riskFlags": risk_flags,
            "recommendations": recs,
        },
        "summary": summary,
        "systemState": state,
    }
