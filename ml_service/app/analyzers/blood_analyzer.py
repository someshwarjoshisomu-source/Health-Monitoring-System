"""Blood report analyzer with practical severity scoring and clinical summaries."""

WHO_RANGES = {
    "hemoglobin": {"min": 12, "max": 16, "unit": "g/dL", "severe_offset": 3},
    "wbc": {"min": 4000, "max": 11000, "unit": "/mcL", "severe_offset": 3000},
    "rbc": {"min": 4.5, "max": 5.5, "unit": "M/mcL", "severe_offset": 1},
    "platelets": {"min": 150000, "max": 400000, "unit": "/mcL", "severe_offset": 50000},
    "bloodSugar": {"min": 70, "max": 100, "unit": "mg/dL", "severe_offset": 40},
    "cholesterol": {"min": 0, "max": 200, "unit": "mg/dL", "severe_offset": 60},
    "creatinine": {"min": 0.6, "max": 1.2, "unit": "mg/dL", "severe_offset": 0.5},
}


def analyze_blood_values(values: dict, reference_source: str = "WHO") -> dict:
    """Analyze blood values against reference ranges."""
    ranges = WHO_RANGES
    abnormalities = []
    insights = []

    for param, value in values.items():
        if value is None or param not in ranges:
            continue
        ref = ranges[param]
        status = "normal"
        severity = "normal"

        if value < ref["min"] - ref["severe_offset"]:
            status, severity = "low", "severe"
        elif value < ref["min"]:
            status, severity = "low", "mild"
        elif value > ref["max"] + ref["severe_offset"]:
            status, severity = "high", "severe"
        elif value > ref["max"]:
            status, severity = "high", "mild"

        deviation_pct = 0.0
        if value < ref["min"]:
            deviation_pct = round(((ref["min"] - value) / ref["min"]) * 100, 1)
        elif value > ref["max"] and ref["max"] > 0:
            deviation_pct = round(((value - ref["max"]) / ref["max"]) * 100, 1)

        abnormalities.append({
            "parameter": param,
            "value": value,
            "normalRange": f"{ref['min']}-{ref['max']} {ref['unit']}",
            "status": status,
            "severity": severity,
            "deviationPercent": deviation_pct,
        })

        if status != "normal":
            label = param.replace("bloodSugar", "Blood Sugar").replace(
                "cholesterol", "Cholesterol"
            )
            insights.append(
                f"{label}: {value} {ref['unit']} is {severity} "
                f"{status} (normal: {ref['min']}-{ref['max']})"
            )

    # Multi-factor risk detection
    multi_factor = []
    bs = values.get("bloodSugar", 0)
    ch = values.get("cholesterol", 0)
    hb = values.get("hemoglobin", 999)
    rbc = values.get("rbc", 999)
    wbc = values.get("wbc", 0)
    cr = values.get("creatinine", 0)

    if bs > 140 and ch > 240:
        multi_factor.append("Cardiac risk: elevated blood sugar + cholesterol")
    if hb < 10 and rbc < 4.0:
        multi_factor.append("Possible anemia: low hemoglobin + low RBC")
    if wbc > 14000:
        multi_factor.append("Possible infection: elevated WBC count")
    if cr > 1.7:
        multi_factor.append("Kidney function concern: elevated creatinine")

    severe_count = sum(1 for a in abnormalities if a["severity"] == "severe")
    mild_count = sum(1 for a in abnormalities if a["severity"] == "mild")
    if severe_count >= 2 or len(multi_factor) >= 2:
        overall = "High"
        severity_label = "Critical"
    elif severe_count >= 1 or len(multi_factor) >= 1 or mild_count >= 3:
        overall = "Medium"
        severity_label = "Mild" if severe_count == 0 and len(multi_factor) == 0 else "Critical"
    else:
        overall = "Low"
        severity_label = "Normal"

    abnormal_findings = [a for a in abnormalities if a["status"] != "normal"]
    if not abnormal_findings:
        summary = "All submitted blood parameters are within the configured reference ranges."
        doctor_summary = "No major hematology or chemistry abnormality detected in the submitted panel."
    else:
        highlighted = ", ".join(
            a["parameter"].replace("bloodSugar", "blood sugar").replace("wbc", "WBC").replace("rbc", "RBC")
            for a in abnormal_findings[:3]
        )
        summary = f"The report shows attention points in {highlighted}."
        doctor_summary = (
            f"{len(abnormal_findings)} parameter(s) are outside range. "
            f"Overall risk is {overall.lower()} with severity labeled {severity_label.lower()}."
        )

    key_findings = []
    for item in abnormal_findings[:4]:
        label = item["parameter"].replace("bloodSugar", "Blood sugar").replace("wbc", "WBC").replace("rbc", "RBC")
        key_findings.append(
            f"{label} is {item['status']} with {item['severity']} deviation."
        )

    recommendations = []
    if any(a["parameter"] == "bloodSugar" and a["status"] == "high" for a in abnormal_findings):
        recommendations.append("Review glucose control context and confirm whether the sample was fasting.")
    if any(a["parameter"] == "cholesterol" and a["status"] == "high" for a in abnormal_findings):
        recommendations.append("Discuss lipid management, diet, and cardiovascular risk factors.")
    if any(a["parameter"] == "hemoglobin" and a["status"] == "low" for a in abnormal_findings):
        recommendations.append("Assess for iron deficiency, blood loss, or other causes of anemia if symptoms are present.")
    if any(a["parameter"] == "creatinine" and a["status"] == "high" for a in abnormal_findings):
        recommendations.append("Recheck renal function and correlate with hydration status, medications, and history.")
    if any(a["parameter"] == "wbc" and a["status"] == "high" for a in abnormal_findings):
        recommendations.append("Correlate the elevated WBC count with infection symptoms or inflammatory conditions.")
    if not recommendations:
        recommendations.append("Continue routine monitoring and repeat labs as clinically indicated.")

    urgent_actions = []
    if overall == "High":
        urgent_actions.append("Arrange prompt clinician review of this blood panel.")
    if any(a["parameter"] == "creatinine" and a["severity"] == "severe" for a in abnormal_findings):
        urgent_actions.append("Escalate possible renal impairment if symptoms or prior kidney disease are present.")
    if any(a["parameter"] == "bloodSugar" and a["severity"] == "severe" for a in abnormal_findings):
        urgent_actions.append("Confirm markedly elevated blood sugar and assess for hyperglycemia symptoms.")

    return {
        "abnormalities": abnormalities,
        "multiFactorRisks": multi_factor,
        "overallRisk": overall,
        "severityLabel": severity_label,
        "summary": summary,
        "doctorSummary": doctor_summary,
        "keyFindings": key_findings,
        "recommendations": recommendations,
        "urgentActions": urgent_actions,
        "insights": insights,
        "referenceSource": reference_source,
    }
