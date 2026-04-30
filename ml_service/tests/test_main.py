from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_read_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Health ML Service - v2.0"}

def test_predict_risk_high():
    response = client.post(
        "/predict",
        json={"heartRate": 120, "sleep": 3, "activity": 10}
    )
    assert response.status_code == 200
    assert response.json()["riskLevel"] == "High"

def test_predict_risk_medium():
    response = client.post(
        "/predict",
        json={"heartRate": 90, "sleep": 5, "activity": 20}
    )
    assert response.status_code == 200
    assert response.json()["riskLevel"] == "Medium"

def test_predict_risk_low():
    response = client.post(
        "/predict",
        json={"heartRate": 70, "sleep": 8, "activity": 45}
    )
    assert response.status_code == 200
    assert response.json()["riskLevel"] == "Low"
