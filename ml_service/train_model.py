import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import train_test_split

# Ensure model is saved inside app directory so main.py can load it easily
MODEL_PATH = os.path.join(
    os.path.dirname(__file__), 'app', 'health_model.joblib'
)


# 1. Generate Synthetic Health Data (Mapping to your SRS ranges)
def generate_data(n=1000):
    np.random.seed(42)
    # HR: 60-100 (Normal), 100-140 (Medium), 140+ (High)
    hr = np.random.randint(50, 180, n)
    # Sleep: 7-9 (Normal), 4-6 (Medium), <4 (High)
    sleep = np.random.randint(2, 10, n)
    # Activity: Higher is generally lower risk
    activity = np.random.randint(0, 10000, n)

    labels = []
    for i in range(n):
        if hr[i] > 145 or sleep[i] < 4:
            labels.append("High")
        elif hr[i] > 110 or sleep[i] < 6:
            labels.append("Medium")
        else:
            labels.append("Low")

    return pd.DataFrame(
        {'heartRate': hr, 'sleep': sleep, 'activity': activity}
    ), labels


# 2. Generate and Split Data
X, y = generate_data()
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# 3. Train Model
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X_train, y_train)

# 4. Evaluate Model
y_pred = model.predict(X_test)

accuracy = accuracy_score(y_test, y_pred)
f1_macro = f1_score(y_test, y_pred, average='macro')
f1_weighted = f1_score(y_test, y_pred, average='weighted')
conf_matrix = confusion_matrix(y_test, y_pred, labels=["Low", "Medium", "High"])
class_report = classification_report(y_test, y_pred)

print("=" * 60)
print("  Health Risk Prediction Model — Evaluation Report")
print("=" * 60)
print(f"\n  Dataset:         {len(X)} samples (synthetic)")
print(f"  Train/Test:      {len(X_train)} / {len(X_test)} (80/20 split)")
print(f"  Model:           RandomForestClassifier (100 trees)")
print(f"  Random State:    42")
print(f"\n  Accuracy:        {accuracy:.4f} ({accuracy * 100:.1f}%)")
print(f"  F1 (macro):      {f1_macro:.4f}")
print(f"  F1 (weighted):   {f1_weighted:.4f}")
print(f"\n{'-' * 60}")
print("  Confusion Matrix (rows=actual, cols=predicted)")
print(f"  Labels: Low, Medium, High\n")
print(f"                Predicted")
print(f"                Low    Med    High")
print(f"  Actual Low  {conf_matrix[0]}")
print(f"  Actual Med  {conf_matrix[1]}")
print(f"  Actual High {conf_matrix[2]}")
print(f"\n{'-' * 60}")
print("  Classification Report:\n")
print(class_report)
print("=" * 60)

# 5. Save Model + Metadata bundle
model_bundle = {
    "model": model,
    "metadata": {
        "model_name": "RandomForest-v2",
        "features": ["heartRate", "sleep", "activity"],
        "training_samples": len(X),
        "accuracy": round(float(accuracy), 4),
        "f1_macro": round(float(f1_macro), 4),
        "f1_weighted": round(float(f1_weighted), 4),
    }
}

joblib.dump(model_bundle, MODEL_PATH)
print(f"\n[OK] Model trained and saved as {MODEL_PATH}")
