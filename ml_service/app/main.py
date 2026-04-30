from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional, List, Dict
import joblib
import numpy as np
import os
import pandas as pd

from app.analyzers.blood_analyzer import analyze_blood_values
from app.analyzers.report_generator import generate_report
from app.analyzers.risk_predictor import assess_input_quality, build_prediction_explanation, RISK_LABELS

app = FastAPI(title="Health ML Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load risk prediction model
MODEL_PATH = os.path.join(os.path.dirname(__file__), 'health_model.joblib')
model_bundle = joblib.load(MODEL_PATH)

if isinstance(model_bundle, dict) and "model" in model_bundle:
    model = model_bundle["model"]
    model_metadata = model_bundle.get("metadata", {})
else:
    model = model_bundle
    model_metadata = {
        "model_name": "RandomForest-v1",
        "training_note": "legacy model bundle without metadata"
    }


# --- Pydantic Models ---

class HealthData(BaseModel):
    heartRate: int
    sleep: float
    activity: int


class BloodValues(BaseModel):
    hemoglobin: Optional[float] = None
    wbc: Optional[float] = None
    rbc: Optional[float] = None
    platelets: Optional[float] = None
    bloodSugar: Optional[float] = None
    cholesterol: Optional[float] = None
    creatinine: Optional[float] = None
    referenceSource: Optional[str] = "WHO"


class ReportRequest(BaseModel):
    symptoms: List[str]
    healthData: Optional[Dict] = {}
    patientName: Optional[str] = "Patient"


# --- Endpoints ---

@app.get("/")
def read_root():
    return {"message": "Health ML Service - v2.0"}


@app.post("/predict")
async def predict_risk(data: HealthData):
    features = pd.DataFrame([{
        "heartRate": data.heartRate,
        "sleep": data.sleep,
        "activity": data.activity,
    }])
    prediction = model.predict(features)[0]
    probabilities = model.predict_proba(features)
    confidence = float(np.max(probabilities))
    probability_map = {
        label: round(float(probabilities[0][index]), 4)
        for index, label in enumerate(RISK_LABELS)
    }
    explanation = build_prediction_explanation(
        heart_rate=data.heartRate,
        sleep=data.sleep,
        activity=data.activity,
        risk_level=prediction
    )
    input_quality = assess_input_quality(
        heart_rate=data.heartRate,
        sleep=data.sleep,
        activity=data.activity
    )
    return {
        "riskLevel": prediction,
        "confidence": round(confidence, 2),
        "engine": model_metadata.get("model_name", "RandomForest-v1"),
        "probabilities": probability_map,
        "summary": explanation["summary"],
        "riskFactors": explanation["riskFactors"],
        "protectiveFactors": explanation["protectiveFactors"],
        "recommendations": explanation["recommendations"],
        "inputQuality": input_quality
    }


@app.post("/blood/analyze")
async def analyze_blood(data: BloodValues):
    values = data.model_dump(exclude={"referenceSource"})
    # Remove None values
    values = {k: v for k, v in values.items() if v is not None}
    result = analyze_blood_values(values, data.referenceSource or "WHO")
    return result


@app.post("/report/summarize")
async def summarize_report(data: ReportRequest):
    result = generate_report(
        patient_name=data.patientName,
        symptoms=data.symptoms,
        health_data=data.healthData or {}
    )
    return result
