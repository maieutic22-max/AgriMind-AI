"""
AgriMind AI — Member 2: Crop Intelligence
Western Maharashtra Agricultural Dataset Training & Cross-Regional Evaluation Pipeline

Compares Dummy, Decision Tree, Random Forest, and XGBoost on 4,513 real field records.
Includes both Stratified K-Fold and Spatial GroupKFold (district-level) evaluation.
Tests cross-dataset generalization against the 2,200 national benchmark.
"""

import json
import os
import sys
import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier
from sklearn.model_selection import StratifiedKFold, GroupKFold, train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.metrics import (
    accuracy_score,
    precision_recall_fscore_support,
    classification_report,
    confusion_matrix
)

# Paths
DATASET_PATH = "ml/datasets/crop_and_fertilizer_western_maharashtra.csv"
BENCHMARK_DATASET_PATH = "ml/datasets/crop_recommendation.csv"
EVAL_OUTPUT_PATH = "ml/evaluation/maharashtra_crop_recommendation_eval.json"
MODEL_SAVE_PATH = "ml/models/crop_recommendation_maharashtra_model.joblib"


def top_k_accuracy(y_true, y_prob, k=3):
    top_k_preds = np.argsort(y_prob, axis=1)[:, -k:]
    hits = sum(y in top_k_preds[i] for i, y in enumerate(y_true))
    return float(hits / len(y_true))


def run_pipeline():
    print("=" * 70)
    print("AgriMind AI — Western Maharashtra Agricultural Dataset Model Benchmark")
    print("=" * 70)

    # 1. Load Dataset
    df = pd.read_csv(DATASET_PATH)
    print(f"Loaded dataset: {df.shape[0]} rows, {df.shape[1]} columns")

    # Clean soil color inconsistencies (e.g. trailing whitespace)
    df["Soil_color"] = df["Soil_color"].str.strip()

    # Features and Target
    feature_cols = ["Soil_color", "Nitrogen", "Phosphorus", "Potassium", "pH", "Rainfall", "Temperature"]
    target_col = "Crop"

    X_raw = df[feature_cols].copy()
    y_raw = df[target_col].copy()
    districts = df["District_Name"].copy()

    # Encode Soil_color
    soil_encoder = LabelEncoder()
    X_raw["Soil_color_enc"] = soil_encoder.fit_transform(X_raw["Soil_color"])
    feature_names = ["Soil_color_enc", "Nitrogen", "Phosphorus", "Potassium", "pH", "Rainfall", "Temperature"]
    X = X_raw[feature_names].values

    # Encode Target Crop
    crop_encoder = LabelEncoder()
    y = crop_encoder.fit_transform(y_raw)
    class_names = list(crop_encoder.classes_)
    n_classes = len(class_names)
    print(f"Target classes ({n_classes}): {class_names}\n")

    # 2. Stratified 80/20 Train/Test Split
    X_train, X_test, y_train, y_test, dist_train, dist_test = train_test_split(
        X, y, districts, test_size=0.20, random_state=42, stratify=y
    )
    print(f"Train set: {X_train.shape[0]} samples | Test set: {X_test.shape[0]} samples")

    # 3. Model Definitions
    models = {
        "Dummy (Stratified)": DummyClassifier(strategy="stratified", random_state=42),
        "Decision Tree": DecisionTreeClassifier(max_depth=12, min_samples_leaf=3, random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=100, max_depth=15, min_samples_leaf=2, random_state=42),
        "XGBoost": XGBClassifier(
            n_estimators=150,
            learning_rate=0.08,
            max_depth=6,
            eval_metric="mlogloss",
            random_state=42
        )
    }

    # 4. 5-Fold Stratified Cross-Validation on Training Set
    cv_stratified = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_results = {}

    print("\n--- 5-Fold Stratified Cross-Validation (Training Set) ---")
    for name, model in models.items():
        fold_accs = []
        fold_f1s = []
        for train_idx, val_idx in cv_stratified.split(X_train, y_train):
            X_f_tr, y_f_tr = X_train[train_idx], y_train[train_idx]
            X_f_va, y_f_va = X_train[val_idx], y_train[val_idx]
            model.fit(X_f_tr, y_f_tr)
            preds = model.predict(X_f_va)
            fold_accs.append(accuracy_score(y_f_va, preds))
            _, _, f1, _ = precision_recall_fscore_support(y_f_va, preds, average="macro", zero_division=0)
            fold_f1s.append(f1)
        
        mean_acc = float(np.mean(fold_accs))
        std_acc = float(np.std(fold_accs))
        mean_f1 = float(np.mean(fold_f1s))
        cv_results[name] = {"cv_accuracy_mean": mean_acc, "cv_accuracy_std": std_acc, "cv_macro_f1_mean": mean_f1}
        print(f"  {name:22s} -> Acc: {mean_acc * 100:.2f}% (+/- {std_acc * 100:.2f}%) | Macro F1: {mean_f1 * 100:.2f}%")

    # 5. Spatial GroupKFold Evaluation (by District)
    print("\n--- Spatial GroupKFold (Cross-District Generalization) ---")
    group_cv = GroupKFold(n_splits=5)
    spatial_results = {}
    for name, model in models.items():
        if "Dummy" in name:
            continue
        s_accs = []
        s_f1s = []
        for tr_idx, val_idx in group_cv.split(X, y, groups=districts):
            y_tr_fold = y[tr_idx]
            y_va_fold = y[val_idx]
            # XGBoost requires contiguous labels [0..num_classes-1] if some classes are missing in fold
            if "XGBoost" in name:
                fold_le = LabelEncoder()
                y_tr_fold_enc = fold_le.fit_transform(y_tr_fold)
                model.fit(X[tr_idx], y_tr_fold_enc)
                # Map validation classes that exist in training
                val_mask = np.isin(y_va_fold, fold_le.classes_)
                if sum(val_mask) > 0:
                    y_va_mapped = fold_le.transform(y_va_fold[val_mask])
                    s_preds = model.predict(X[val_idx][val_mask])
                    s_accs.append(accuracy_score(y_va_mapped, s_preds))
                    _, _, s_f1, _ = precision_recall_fscore_support(y_va_mapped, s_preds, average="macro", zero_division=0)
                    s_f1s.append(s_f1)
            else:
                model.fit(X[tr_idx], y_tr_fold)
                s_preds = model.predict(X[val_idx])
                s_accs.append(accuracy_score(y_va_fold, s_preds))
                _, _, s_f1, _ = precision_recall_fscore_support(y_va_fold, s_preds, average="macro", zero_division=0)
                s_f1s.append(s_f1)

        spatial_results[name] = {
            "spatial_acc_mean": float(np.mean(s_accs)),
            "spatial_acc_std": float(np.std(s_accs)),
            "spatial_macro_f1": float(np.mean(s_f1s))
        }
        print(f"  {name:22s} -> Spatial Acc: {np.mean(s_accs) * 100:.2f}% (+/- {np.std(s_accs) * 100:.2f}%) | Macro F1: {np.mean(s_f1s) * 100:.2f}%")

    # 6. Test Set Final Evaluation
    print("\n--- Test Set Evaluation (80/20 Stratified Split) ---")
    test_eval = {}
    trained_models = {}

    for name, model in models.items():
        model.fit(X_train, y_train)
        y_pred = model.predict(X_test)
        y_prob = model.predict_proba(X_test)
        
        acc = float(accuracy_score(y_test, y_pred))
        macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="macro", zero_division=0)
        weighted_p, weighted_r, weighted_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="weighted", zero_division=0)
        top3_acc = top_k_accuracy(y_test, y_prob, k=3)
        top5_acc = top_k_accuracy(y_test, y_prob, k=5)
        cm = confusion_matrix(y_test, y_pred).tolist()

        test_eval[name] = {
            "accuracy": acc,
            "macro_precision": float(macro_p),
            "macro_recall": float(macro_r),
            "macro_f1": float(macro_f1),
            "weighted_f1": float(weighted_f1),
            "top_3_accuracy": float(top3_acc),
            "top_5_accuracy": float(top5_acc),
            "confusion_matrix": cm
        }
        trained_models[name] = model

        print(f"Model: {name}")
        print(f"  Accuracy:      {acc * 100:.2f}%")
        print(f"  Macro F1:      {macro_f1 * 100:.2f}%")
        print(f"  Weighted F1:   {weighted_f1 * 100:.2f}%")
        print(f"  Top-3 Acc:     {top3_acc * 100:.2f}%")
        print(f"  Top-5 Acc:     {top5_acc * 100:.2f}%\n")

    # 7. Cross-Dataset Generalization Test
    print("--- Cross-Dataset Generalization Analysis ---")
    CROP_MAPPING = {
        "Cotton": "cotton",
        "Maize": "maize",
        "Rice": "rice",
        "Tur": "pigeonpeas",
        "Grapes": "grapes",
        "Urad": "blackgram",
        "Moong": "mungbean",
        "Gram": "chickpea",
        "Masoor": "lentil"
    }
    
    # Overlapping samples
    mapped_crops = list(CROP_MAPPING.keys())
    overlap_samples = df[df["Crop"].isin(mapped_crops)].copy()
    print(f"Total overlapping samples in Maharashtra dataset: {len(overlap_samples)} out of 4,513 ({len(overlap_samples)/len(df)*100:.1f}%)")
    print(f"Overlapping crops: {mapped_crops}")

    # Test existing 2,200 national production model on Maharashtra overlapping samples
    cross_gen_results = {}
    try:
        import joblib
        prod_bundle = joblib.load("ml/models/crop_recommendation_model.joblib")
        prod_model = prod_bundle["model"]
        prod_classes = list(prod_bundle["classes"])

        # Prepare test DataFrame with aligned columns
        # Experiment 1: Raw features (imputing 70% humidity)
        test_df_raw = pd.DataFrame({
            "N": overlap_samples["Nitrogen"].values,
            "P": overlap_samples["Phosphorus"].values,
            "K": overlap_samples["Potassium"].values,
            "temperature": overlap_samples["Temperature"].values,
            "humidity": [70.0] * len(overlap_samples),
            "ph": overlap_samples["pH"].values,
            "rainfall": overlap_samples["Rainfall"].values
        })
        y_true_national = [CROP_MAPPING[c] for c in overlap_samples["Crop"]]

        preds_raw_idx = prod_model.predict(test_df_raw)
        preds_raw = [prod_classes[i] if isinstance(i, (int, np.integer)) else i for i in preds_raw_idx]
        acc_raw = accuracy_score(y_true_national, preds_raw)

        # Experiment 2: Normalized Seasonal Rainfall (Annual rainfall / 4 for 4-month monsoon season)
        test_df_norm = test_df_raw.copy()
        test_df_norm["rainfall"] = overlap_samples["Rainfall"].values / 4.0
        preds_norm_idx = prod_model.predict(test_df_norm)
        preds_norm = [prod_classes[i] if isinstance(i, (int, np.integer)) else i for i in preds_norm_idx]
        acc_norm = accuracy_score(y_true_national, preds_norm)

        cross_gen_results = {
            "total_overlapping_samples": len(overlap_samples),
            "national_model_on_raw_maharashtra_acc": float(acc_raw),
            "national_model_on_seasonally_scaled_maharashtra_acc": float(acc_norm)
        }
        print(f"\nNational 2,200 Model on Raw Maharashtra Data (Annual Rain):     {acc_raw * 100:.2f}% Acc")
        print(f"National 2,200 Model on Scaled Maharashtra Data (Seasonal Rain):    {acc_norm * 100:.2f}% Acc")
    except Exception as e:
        print(f"Cross-generalization check skipped or failed: {e}")

    # 8. Save Full Evaluation JSON
    eval_payload = {
        "dataset_name": "Crop and Fertilizer Dataset for Western Maharashtra",
        "total_samples": len(df),
        "total_classes": n_classes,
        "classes": class_names,
        "features": feature_names,
        "cross_validation": cv_results,
        "spatial_cross_validation": spatial_results,
        "test_evaluation": test_eval,
        "cross_dataset_generalization": cross_gen_results
    }

    os.makedirs(os.path.dirname(EVAL_OUTPUT_PATH), exist_ok=True)
    with open(EVAL_OUTPUT_PATH, "w") as f:
        json.dump(eval_payload, f, indent=2)
    print(f"\nEvaluation metrics saved to {EVAL_OUTPUT_PATH}")

    # 9. Save Maharashtra Model Artifact (WITHOUT touching existing production model)
    import joblib
    best_model = trained_models["Random Forest"]
    artifact = {
        "model": best_model,
        "feature_names": feature_names,
        "classes": class_names,
        "soil_encoder": soil_encoder,
        "crop_encoder": crop_encoder,
        "evaluation_summary": test_eval["Random Forest"]
    }
    os.makedirs(os.path.dirname(MODEL_SAVE_PATH), exist_ok=True)
    joblib.dump(artifact, MODEL_SAVE_PATH)
    print(f"Maharashtra experimental model saved to: {MODEL_SAVE_PATH}")
    print("EXISTING PRODUCTION MODEL `crop_recommendation_model.joblib` REMAINS INTACT AND UNMODIFIED.")


if __name__ == "__main__":
    run_pipeline()
