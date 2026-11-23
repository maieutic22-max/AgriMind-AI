"""
AgriMind AI - 51-Crop Precision Recommendation Model Training & Benchmarking Pipeline
Module: Crop Intelligence (Member 2)
Engine: Engine 1 - Expanded National Multi-Crop Precision Recommender (51 Crops)
Dataset: ml/datasets/crop_recommendation_51crops.csv (6,596 genuine agronomic observations)
Candidate Models: DummyClassifier (Baseline), Decision Tree, Random Forest, XGBoost
Evaluation Protocol: 80/20 Stratified Split, 5-Fold Stratified CV, Accuracy, Macro/Weighted F1, Top-3, Top-5, Confusion Matrix
"""

import os
import json
import time
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import joblib

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.preprocessing import LabelEncoder
from sklearn.dummy import DummyClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

FEATURE_NAMES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
TARGET_NAME = "label"
RANDOM_STATE = 42

def calculate_top_k_accuracy(y_true, y_proba, k=3):
    """Calculate whether the true class index is in the top-k highest probabilities."""
    top_k_preds = np.argsort(y_proba, axis=1)[:, -k:]
    hits = [y_true[i] in top_k_preds[i] for i in range(len(y_true))]
    return float(np.mean(hits))

def run_pipeline():
    start_time = time.time()
    print("=" * 80)
    print("AgriMind AI - Engine 1: 51-Crop Precision Recommendation Training Pipeline")
    print("=" * 80)

    # 1. Load Dataset
    data_path = os.path.join("ml", "datasets", "crop_recommendation_51crops.csv")
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Dataset not found at {data_path}")

    df = pd.read_csv(data_path)
    print(f"[1/6] Dataset loaded successfully from {data_path}")
    print(f"      Total records: {len(df):,}, Features: {len(FEATURE_NAMES)}, Crop Classes: {df[TARGET_NAME].nunique()}")

    X = df[FEATURE_NAMES]
    y = df[TARGET_NAME]

    # 2. Encode Labels
    le = LabelEncoder()
    y_encoded = le.fit_transform(y)
    num_classes = len(le.classes_)
    print(f"[2/6] Encoded {num_classes} crop classes.")

    # 3. Stratified 80/20 Train-Test Split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y_encoded,
        test_size=0.20,
        random_state=RANDOM_STATE,
        stratify=y_encoded
    )
    print(f"[3/6] Stratified Split: Train set = {len(X_train):,} samples, Test set = {len(X_test):,} samples")

    # 4. Define Candidate Models
    models = {
        "DummyClassifier (Baseline)": DummyClassifier(strategy="most_frequent", random_state=RANDOM_STATE),
        "Decision Tree": DecisionTreeClassifier(random_state=RANDOM_STATE),
        "Random Forest": RandomForestClassifier(n_estimators=100, random_state=RANDOM_STATE, n_jobs=-1),
        "XGBoost": XGBClassifier(
            n_estimators=100,
            learning_rate=0.1,
            max_depth=5,
            random_state=RANDOM_STATE,
            eval_metric="mlogloss",
            n_jobs=-1
        )
    }

    # 5. Evaluate Models with 5-Fold Stratified Cross-Validation & Test Set Metrics
    print("\n[4/6] Running 5-Fold Stratified Cross-Validation & Test Set Evaluation...")
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    results = {}
    fitted_models = {}

    for name, model in models.items():
        print(f"\n---> Evaluating: {name}")

        # 5-fold CV on Train set
        cv_scores = cross_val_score(model, X_train, y_train, cv=cv, scoring="accuracy", n_jobs=-1)
        cv_mean = float(np.mean(cv_scores))
        cv_std = float(np.std(cv_scores))
        print(f"     5-Fold CV Accuracy: {cv_mean * 100:.2f}% (std: {cv_std * 100:.2f}%)")

        # Fit on full Train set
        t0 = time.time()
        model.fit(X_train, y_train)
        fit_duration = time.time() - t0

        # Predict on Test set
        y_pred = model.predict(X_test)

        test_acc = float(accuracy_score(y_test, y_pred))
        macro_prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
        macro_rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
        macro_f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
        weighted_f1 = float(f1_score(y_test, y_pred, average="weighted", zero_division=0))

        # Top-k accuracy (if probabilities available)
        if hasattr(model, "predict_proba"):
            y_proba = model.predict_proba(X_test)
            top3_acc = calculate_top_k_accuracy(y_test, y_proba, k=3)
            top5_acc = calculate_top_k_accuracy(y_test, y_proba, k=5)
        else:
            top3_acc = None
            top5_acc = None

        print(f"     Test Accuracy:   {test_acc * 100:.2f}%")
        print(f"     Test Macro F1:   {macro_f1 * 100:.2f}%")
        print(f"     Test Weighted F1:{weighted_f1 * 100:.2f}%")
        if top3_acc is not None:
            print(f"     Top-3 Accuracy:  {top3_acc * 100:.2f}%")
            print(f"     Top-5 Accuracy:  {top5_acc * 100:.2f}%")

        cm = confusion_matrix(y_test, y_pred).tolist()

        results[name] = {
            "cv_accuracy_mean": cv_mean,
            "cv_accuracy_std": cv_std,
            "test_accuracy": test_acc,
            "macro_precision": macro_prec,
            "macro_recall": macro_rec,
            "macro_f1": macro_f1,
            "weighted_f1": weighted_f1,
            "top3_accuracy": top3_acc,
            "top5_accuracy": top5_acc,
            "fit_time_seconds": round(fit_duration, 4),
            "confusion_matrix": cm
        }
        fitted_models[name] = model

    # 6. Model Comparison Table & Selection
    print("\n" + "=" * 80)
    print("[5/6] Multi-Model Benchmark Comparison (51 Crop Classes)")
    print("=" * 80)
    print(f"{'Model':<28} | {'CV Acc (5-Fold)':<15} | {'Test Acc':<10} | {'Macro F1':<10} | {'Top-3 Acc':<10} | {'Top-5 Acc':<10}")
    print("-" * 92)
    for name, m in results.items():
        top3_str = f"{m['top3_accuracy']*100:.2f}%" if m['top3_accuracy'] is not None else "N/A"
        top5_str = f"{m['top5_accuracy']*100:.2f}%" if m['top5_accuracy'] is not None else "N/A"
        print(f"{name:<28} | {m['cv_accuracy_mean']*100:.2f}% ± {m['cv_accuracy_std']*100:.2f}% | {m['test_accuracy']*100:.2f}%     | {m['macro_f1']*100:.2f}%     | {top3_str:<10} | {top5_str:<10}")

    # Determine Best Model
    candidates = {k: v for k, v in results.items() if "Dummy" not in k}
    best_model_name = max(candidates.keys(), key=lambda k: (candidates[k]["macro_f1"], candidates[k]["test_accuracy"]))
    best_model = fitted_models[best_model_name]
    best_metrics = results[best_model_name]

    print("\n" + "*" * 80)
    print(f"WINNING MODEL SELECTED: {best_model_name}")
    print(f"5-Fold CV Accuracy: {best_metrics['cv_accuracy_mean']*100:.2f}% ± {best_metrics['cv_accuracy_std']*100:.2f}%")
    print(f"Test Accuracy:      {best_metrics['test_accuracy']*100:.2f}%")
    print(f"Test Macro F1:      {best_metrics['macro_f1']*100:.2f}%")
    print(f"Test Weighted F1:   {best_metrics['weighted_f1']*100:.2f}%")
    if best_metrics['top3_accuracy'] is not None:
        print(f"Top-3 Accuracy:     {best_metrics['top3_accuracy']*100:.2f}%")
        print(f"Top-5 Accuracy:     {best_metrics['top5_accuracy']*100:.2f}%")
    print("*" * 80)

    # 7. Save Model Artifact & Metadata
    os.makedirs(os.path.join("ml", "models"), exist_ok=True)
    os.makedirs(os.path.join("ml", "evaluation"), exist_ok=True)

    artifact_path = os.path.join("ml", "models", "crop_recommendation_51crops_model.joblib")
    artifact_bundle = {
        "model_name": best_model_name,
        "model": best_model,
        "label_encoder": le,
        "feature_names": FEATURE_NAMES,
        "classes": le.classes_.tolist(),
        "metrics": {
            "test_accuracy": best_metrics["test_accuracy"],
            "macro_f1": best_metrics["macro_f1"],
            "weighted_f1": best_metrics["weighted_f1"],
            "top3_accuracy": best_metrics["top3_accuracy"],
            "top5_accuracy": best_metrics["top5_accuracy"],
            "cv_accuracy_mean": best_metrics["cv_accuracy_mean"],
            "cv_accuracy_std": best_metrics["cv_accuracy_std"]
        },
        "training_metadata": {
            "dataset": "crop_recommendation_51crops.csv",
            "dataset_rows": len(df),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "num_classes": num_classes,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "random_state": RANDOM_STATE,
            "sklearn_version": getattr(joblib, "__version__", "1.6.0")
        }
    }
    joblib.dump(artifact_bundle, artifact_path)
    artifact_size_mb = os.path.getsize(artifact_path) / (1024 * 1024)
    print(f"\n[6/6] Saved model artifact bundle to: {artifact_path} ({artifact_size_mb:.2f} MB)")

    # Save detailed evaluation JSON
    eval_json_path = os.path.join("ml", "evaluation", "crop_recommendation_51crops_eval.json")
    eval_payload = {
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_name": "crop_recommendation_51crops.csv",
        "feature_names": FEATURE_NAMES,
        "classes": le.classes_.tolist(),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "selected_model": best_model_name,
        "benchmark_results": results
    }
    with open(eval_json_path, "w") as f:
        json.dump(eval_payload, f, indent=2)
    print(f"      Saved evaluation benchmark report to: {eval_json_path}")

    # Generate and print classification report for best model
    best_y_pred = best_model.predict(X_test)
    report_str = classification_report(y_test, best_y_pred, target_names=le.classes_, digits=4)
    print("\nDetailed Classification Report for Winning Model:")
    print(report_str)

    total_duration = time.time() - start_time
    print(f"Pipeline completed in {total_duration:.2f} seconds.")
    return best_model_name, results

if __name__ == "__main__":
    run_pipeline()
