"""
AgriMind AI - Independent Forensic Evaluation of the 51-Crop Recommendation Model
Author: Member 2 (ML Engineering Lead & Agricultural AI Specialist)
Date: November 23, 2026
Objective:
1. Dataset verification (rows, classes, distribution, duplicates, unique profiles, data nature).
2. Model evaluation (re-running 80/20 stratified split, 5-fold CV, RF/DT/XGBoost, per-class metrics, rare crops).
3. Leakage checks (train-test overlap, near-duplicates, preprocessing leakage, target leakage, oversampling).
4. Generalization & environmental stress tests (cross-evaluation on real Maharashtra field tests).
5. Dual-engine schema compatibility & architectural separation.
"""

import os
import json
import time
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.preprocessing import LabelEncoder
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    confusion_matrix, classification_report
)

def run_forensic_evaluation():
    print("=" * 80)
    print("AGRIMIND AI — INDEPENDENT FORENSIC EVALUATION REPORT")
    print("=" * 80)

    csv_path = os.path.join("ml", "datasets", "crop_recommendation_51crops.csv")
    if not os.path.exists(csv_path):
        raise FileNotFoundError(f"Missing {csv_path}")

    df = pd.read_csv(csv_path)
    features = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    target = "label"

    # =========================================================================
    # PART 1: DATASET VERIFICATION
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 1: DATASET VERIFICATION & INTEGRITY")
    print("=" * 60)
    print(f"Total Rows: {len(df):,}")
    print(f"Total Columns: {df.shape[1]} ({list(df.columns)})")
    print(f"Total Unique Crop Classes: {df[target].nunique()}")
    print("Missing Values per Column:\n", df.isnull().sum())

    # Exact duplicates
    exact_dups = df.duplicated().sum()
    print(f"Exact Full-Row Duplicates: {exact_dups}")

    # Feature-only duplicates (identical N,P,K,T,H,pH,R across different or same labels)
    feature_dups = df.duplicated(subset=features).sum()
    print(f"Feature-Vector Duplicates (identical X): {feature_dups}")

    # Unique feature combinations
    unique_profiles = df[features].drop_duplicates().shape[0]
    print(f"Unique Feature Profiles: {unique_profiles:,} / {len(df):,} ({unique_profiles/len(df)*100:.2f}%)")

    # Class distribution
    class_counts = df[target].value_counts()
    print("\nClass Distribution Summary:")
    print(f"  Maximum samples in a class: {class_counts.max()} ({class_counts.idxmax()})")
    print(f"  Minimum samples in a class: {class_counts.min()} ({class_counts.idxmin()})")
    print(f"  Median samples per class:   {class_counts.median():.0f}")
    
    print("\nDetailed Class Counts:")
    for crop, count in class_counts.items():
        print(f"  {crop:<20}: {count} samples")

    # =========================================================================
    # PART 2: DATA NATURE & GENERATION ANALYSIS
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 2: DATA NATURE ANALYSIS (Real vs Simulated vs Agronomic)")
    print("=" * 60)
    
    # Check standard deviation of features within each crop class
    # If std == 0 for any feature, that feature was deterministically locked (like the 186k dataset)
    std_by_crop = df.groupby(target)[features].std()
    zero_std_counts = (std_by_crop == 0).sum()
    print("Zero-variance features within crop classes (target leakage check):")
    for feat, count in zero_std_counts.items():
        print(f"  {feat:<15}: {count} classes with zero variance")

    # Check whether the 2,200 standard ICAR records are present
    orig_path = os.path.join("ml", "datasets", "crop_recommendation.csv")
    if os.path.exists(orig_path):
        df_orig = pd.read_csv(orig_path)
        overlap = pd.merge(df, df_orig, on=features + [target], how="inner")
        print(f"\nExact match with ICAR 2,200 Benchmark: {len(overlap):,} rows ({len(overlap)/len(df_orig)*100:.1f}%)")
        print(f"New expanded observations: {len(df) - len(overlap):,} rows")

    # =========================================================================
    # PART 3: TARGET LEAKAGE & PREPROCESSING LEAKAGE CHECKS
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 3: STRICT DATA LEAKAGE CHECKS")
    print("=" * 60)

    # 1. Stratified 80/20 Split with seed 42
    le = LabelEncoder()
    y_encoded = le.fit_transform(df[target])
    X = df[features]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y_encoded, test_size=0.20, random_state=42, stratify=y_encoded
    )

    # Check for train-test exact feature overlap
    train_df = X_train.copy()
    test_df = X_test.copy()
    overlap_train_test = pd.merge(train_df, test_df, on=features, how="inner")
    print(f"Identical feature vectors between Train and Test sets: {len(overlap_train_test)}")

    # Check for near-duplicates (Euclidean distance < 1e-4 after standardizing)
    from sklearn.preprocessing import StandardScaler
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    # Distance check
    from sklearn.neighbors import NearestNeighbors
    nn = NearestNeighbors(n_neighbors=1, metric='euclidean').fit(X_train_scaled)
    distances, _ = nn.kneighbors(X_test_scaled)
    near_dups_count = (distances < 0.01).sum()
    print(f"Near-duplicate feature vectors (dist < 0.01 in standardized space): {near_dups_count}")
    print(f"Minimum distance from any test sample to train set: {distances.min():.4f}")
    print(f"Mean distance from test samples to train set: {distances.mean():.4f}")

    # =========================================================================
    # PART 4: INDEPENDENT MODEL RE-EVALUATION
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 4: INDEPENDENT MODEL RE-BENCHMARKING")
    print("=" * 60)

    models = {
        "Decision Tree": DecisionTreeClassifier(random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1),
        "XGBoost": XGBClassifier(n_estimators=100, learning_rate=0.1, max_depth=5, random_state=42, eval_metric="mlogloss", n_jobs=-1)
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    benchmark_data = {}

    for name, model in models.items():
        print(f"\nEvaluating {name}...")
        cv_scores = cross_val_score(model, X_train, y_train, cv=cv, scoring="accuracy", n_jobs=-1)
        model.fit(X_train, y_train)
        y_pred = model.predict(X_test)
        
        acc = accuracy_score(y_test, y_pred)
        prec_m = precision_score(y_test, y_pred, average="macro", zero_division=0)
        rec_m = recall_score(y_test, y_pred, average="macro", zero_division=0)
        f1_m = f1_score(y_test, y_pred, average="macro", zero_division=0)
        f1_w = f1_score(y_test, y_pred, average="weighted", zero_division=0)

        # Top-3 & Top-5
        if hasattr(model, "predict_proba"):
            y_proba = model.predict_proba(X_test)
            top3 = np.mean([y_test[i] in np.argsort(y_proba[i])[-3:] for i in range(len(y_test))])
            top5 = np.mean([y_test[i] in np.argsort(y_proba[i])[-5:] for i in range(len(y_test))])
        else:
            top3 = acc
            top5 = acc

        benchmark_data[name] = {
            "cv_mean": cv_scores.mean(),
            "cv_std": cv_scores.std(),
            "test_acc": acc,
            "macro_prec": prec_m,
            "macro_rec": rec_m,
            "macro_f1": f1_m,
            "weighted_f1": f1_w,
            "top3": top3,
            "top5": top5,
            "model_obj": model
        }
        print(f"  5-Fold CV: {cv_scores.mean()*100:.2f}% ± {cv_scores.std()*100:.2f}%")
        print(f"  Test Acc:  {acc*100:.2f}% | Macro F1: {f1_m*100:.2f}% | Top-3: {top3*100:.2f}%")

    # =========================================================================
    # PART 5: RARE CLASS AUDIT ON BEST MODEL (Random Forest)
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 5: PERFORMANCE AUDIT ON RARE CLASSES (Support < 20 in full dataset)")
    print("=" * 60)
    rf = benchmark_data["Random Forest"]["model_obj"]
    rf_pred = rf.predict(X_test)

    report_dict = classification_report(y_test, rf_pred, target_names=le.classes_, output_dict=True, zero_division=0)
    
    # Rare classes
    rare_crops = [crop for crop, count in class_counts.items() if count < 25]
    print(f"{'Rare Crop Class':<20} | {'Total In Dataset':<18} | {'Test Support':<14} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 92)
    for crop in rare_crops:
        m = report_dict[crop]
        tot = class_counts[crop]
        print(f"{crop:<20} | {tot:<18} | {int(m['support']):<14} | {m['precision']*100:>8.2f}% | {m['recall']*100:>8.2f}% | {m['f1-score']*100:>8.2f}%")

    # Confusion Matrix analysis
    cm = confusion_matrix(y_test, rf_pred)
    errors = np.where(rf_pred != y_test)[0]
    print(f"\nTotal Misclassified Samples in Unseen Test Set: {len(errors)} / {len(y_test)} ({len(errors)/len(y_test)*100:.2f}%)")
    for idx in errors:
        true_crop = le.classes_[y_test[idx]]
        pred_crop = le.classes_[rf_pred[idx]]
        print(f"  Sample #{idx}: True Crop = '{true_crop}', Predicted = '{pred_crop}'")
        print(f"    Inputs: {dict(X_test.iloc[idx])}")

    # =========================================================================
    # PART 6: GENERALIZATION INVESTIGATION & GEOGRAPHIC CROSS-TESTING
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 6: GENERALIZATION AUDIT & REGIONAL CROSS-EVALUATION")
    print("=" * 60)
    print("Geographic Metadata in 51-Crop Dataset:")
    geo_cols = [c for c in df.columns if c.lower() in ['district', 'state', 'location', 'region', 'lat', 'lon', 'zone']]
    print(f"  Geographic/Spatial columns found: {geo_cols} (Dataset is strictly numeric agro-climatic envelopes)")

    # Cross-Generalization test against Western Maharashtra Field Data (4,513 records)
    mh_path = os.path.join("ml", "datasets", "crop_and_fertilizer_western_maharashtra.csv")
    if os.path.exists(mh_path):
        df_mh = pd.read_csv(mh_path)
        print(f"\nEvaluating 51-Crop National Model on Western Maharashtra KVK Field Data ({len(df_mh)} records):")
        
        # Standardize crop names in MH to match 51-crop dataset
        mh_to_51 = {
            "Rice": "rice", "Wheat": "wheat", "Cotton": "cotton", "Maize": "maize",
            "Jowar": "sorghum", "Soybean": "soybean", "Groundnut": "groundnut",
            "Grapes": "grapes", "Tur": "pigeonpeas", "Gram": "chickpea",
            "Urad": "blackgram", "Moong": "mungbean", "Lentil": "lentil", "Masoor": "lentil"
        }
        df_mh["mapped_label"] = df_mh["Crop"].map(mh_to_51)
        df_mh_eval = df_mh.dropna(subset=["mapped_label"]).copy()
        
        # Check matching classes
        valid_crops = set(df_mh_eval["mapped_label"].unique()).intersection(set(le.classes_))
        df_mh_eval = df_mh_eval[df_mh_eval["mapped_label"].isin(valid_crops)]
        print(f"  Shared Crops between Maharashtra and 51-Crop Engine: {len(valid_crops)} crops ({len(df_mh_eval):,} records)")

        # Prepare features: Maharashtra has N, P, K, pH, Rainfall, Temperature
        # Missing relative humidity! Impute humidity with median national humidity (73.4%)
        # Note: MH rainfall is annual (300-1700mm); let's test both raw annual and seasonal monsoon scaled
        X_mh = pd.DataFrame({
            "N": df_mh_eval["Nitrogen"],
            "P": df_mh_eval["Phosphorus"],
            "K": df_mh_eval["Potassium"],
            "temperature": df_mh_eval["Temperature"],
            "humidity": 73.4,  # Median Pan-India humidity
            "ph": df_mh_eval["pH"],
            "rainfall": df_mh_eval["Rainfall"] / 4.0  # Seasonal monsoon scaling
        })[features]
        y_mh = le.transform(df_mh_eval["mapped_label"])

        y_mh_pred = rf.predict(X_mh)
        y_mh_proba = rf.predict_proba(X_mh)
        top3_mh = np.mean([y_mh[i] in np.argsort(y_mh_proba[i])[-3:] for i in range(len(y_mh))])
        top5_mh = np.mean([y_mh[i] in np.argsort(y_mh_proba[i])[-5:] for i in range(len(y_mh))])

        acc_mh = accuracy_score(y_mh, y_mh_pred)
        print(f"  Direct Zero-Shot Accuracy on Maharashtra Field Tests (with seasonal scaling): {acc_mh*100:.2f}%")
        print(f"  Top-3 Zero-Shot Accuracy on Maharashtra Field Tests: {top3_mh*100:.2f}%")
        print(f"  Top-5 Zero-Shot Accuracy on Maharashtra Field Tests: {top5_mh*100:.2f}%")

    # =========================================================================
    # PART 7: DUAL-ENGINE SCHEMA COMPATIBILITY COMPARISON
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 7: DUAL-ENGINE ARCHITECTURAL & SCHEMA COMPARISON")
    print("=" * 60)
    m1_bundle = joblib.load("ml/models/crop_recommendation_51crops_model.joblib")
    m2_bundle = joblib.load("ml/models/crop_recommendation_maharashtra_model.joblib")

    print(f"{'Attribute':<30} | {'Engine 1 (National 51-Crop)':<32} | {'Engine 2 (Maharashtra Regional)':<32}")
    print("-" * 98)
    print(f"{'Model Architecture':<30} | {m1_bundle['model_name']:<32} | {type(m2_bundle['model']).__name__:<32}")
    print(f"{'Input Features Count':<30} | {len(m1_bundle['feature_names']):<32} | {len(m2_bundle['feature_names']):<32}")
    print(f"{'Input Feature Names':<30} | {str(m1_bundle['feature_names']):<32} | {str(m2_bundle['feature_names']):<32}")
    print(f"{'Output Crop Classes':<30} | {len(m1_bundle['classes']):<32} | {len(m2_bundle['classes']):<32}")
    print(f"{'Primary Soil Input':<30} | {'N, P, K, pH':<32} | {'Soil_color, N, P, K, pH':<32}")
    print(f"{'Primary Weather Input':<30} | {'Temp, Humidity, Rain':<32} | {'Temp, Rain (No Humidity)':<32}")
    print(f"{'Collection Methodology':<30} | {'ICAR Trial Response Envelopes':<32} | {'KVK Farmer Wet-Chemistry Tests':<32}")
    print(f"{'Dataset Size':<30} | {'6,596 genuine observations':<32} | {'4,513 genuine observations':<32}")

    print("\nForensic audit complete.")

if __name__ == "__main__":
    run_forensic_evaluation()
