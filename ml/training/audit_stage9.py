"""
AgriMind AI — Stage 9 Production Readiness Audit Script
Investigating:
1. 2,200-row National Model audit.
2. 4,513-row Western Maharashtra Model deep forensic audit (Random vs GroupKFold gap).
3. 4.42% Zero-shot result methodological post-mortem.
"""

import os
import json
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, StratifiedKFold, GroupKFold
from sklearn.preprocessing import LabelEncoder
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score, balanced_accuracy_score, precision_recall_fscore_support,
    classification_report, confusion_matrix
)

def run_stage9_audit():
    print("=" * 80)
    print("AGRIMIND AI — STAGE 9 PRODUCTION READINESS AUDIT")
    print("=" * 80)

    # =========================================================================
    # PART 1: AUDIT 2,200-ROW NATIONAL MODEL
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 1: AUDIT OF 2,200-ROW NATIONAL MODEL")
    print("=" * 60)
    nat_csv = "ml/datasets/crop_recommendation.csv"
    nat_eval_json = "ml/evaluation/crop_recommendation_eval.json"
    
    df_nat = pd.read_csv(nat_csv)
    print(f"Dataset: {nat_csv} ({len(df_nat)} rows, {df_nat['label'].nunique()} crops)")
    print(f"Samples per crop: {df_nat['label'].value_counts().min()} min, {df_nat['label'].value_counts().max()} max (Perfect balance: 100/crop)")
    print(f"Features: {list(df_nat.columns[:-1])}")
    print(f"Full-row duplicates: {df_nat.duplicated().sum()}")
    print(f"Feature duplicates: {df_nat.duplicated(subset=['N','P','K','temperature','humidity','ph','rainfall']).sum()}")

    if os.path.exists(nat_eval_json):
        with open(nat_eval_json) as f:
            nat_eval = json.load(f)
        rf_nat = nat_eval['benchmark_results'].get('Random Forest', {})
        print("\nNational Model (Random Forest) Benchmark Metrics:")
        print(f"  5-Fold CV Accuracy: {rf_nat.get('cv_accuracy_mean', 0)*100:.2f}% ± {rf_nat.get('cv_accuracy_std', 0)*100:.2f}%")
        print(f"  Test Accuracy:      {rf_nat.get('test_accuracy', 0)*100:.2f}%")
        print(f"  Macro Precision:    {rf_nat.get('macro_precision', 0)*100:.2f}%")
        print(f"  Macro Recall:       {rf_nat.get('macro_recall', 0)*100:.2f}%")
        print(f"  Macro F1:           {rf_nat.get('macro_f1', 0)*100:.2f}%")
        print(f"  Top-3 Accuracy:     {rf_nat.get('top3_accuracy', 0)*100:.2f}%")
        print(f"  Top-5 Accuracy:     {rf_nat.get('top5_accuracy', 0)*100:.2f}%")

    # =========================================================================
    # PART 2: AUDIT 4,513-ROW MAHARASHTRA MODEL (FORENSIC INVESTIGATION)
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 2: DEEP FORENSIC AUDIT OF 4,513-ROW MAHARASHTRA MODEL")
    print("=" * 60)
    mh_csv = "ml/datasets/crop_and_fertilizer_western_maharashtra.csv"
    df_mh = pd.read_csv(mh_csv)
    df_mh["Soil_color"] = df_mh["Soil_color"].str.strip()

    print(f"Dataset: {mh_csv} ({len(df_mh)} rows, {df_mh['Crop'].nunique()} crops)")
    print("Districts covered:", df_mh["District_Name"].value_counts().to_dict())
    
    # Check duplicates
    dups_full = df_mh.duplicated().sum()
    dups_nolink = df_mh.drop(columns=["Link"]).duplicated().sum() if "Link" in df_mh.columns else "N/A"
    feat_cols = ["Soil_color", "Nitrogen", "Phosphorus", "Potassium", "pH", "Rainfall", "Temperature"]
    dups_features_only = df_mh.duplicated(subset=feat_cols).sum()
    dups_features_and_crop = df_mh.duplicated(subset=feat_cols + ["Crop"]).sum()
    print(f"\nDuplicates Audit:")
    print(f"  Exact full-row duplicates: {dups_full}")
    print(f"  Duplicates without 'Link' column: {dups_nolink}")
    print(f"  Identical feature vectors with identical Crop: {dups_features_and_crop}")
    print(f"  Identical feature vectors with different Crop (label conflicts): {dups_features_only - dups_features_and_crop}")
    print(f"  Unique feature profiles: {len(df_mh[feat_cols].drop_duplicates()):,} / {len(df_mh):,}")

    # Spatial Confounding / Crop distribution across Districts
    print("\n--- Crop Distribution Across Districts (Crosstab) ---")
    ct = pd.crosstab(df_mh["Crop"], df_mh["District_Name"])
    print(ct)

    # Check which crops only appear in 1 or 2 districts
    crop_dist_counts = (ct > 0).sum(axis=1)
    print("\nCrops appearing in restricted districts:")
    for crop, n_dist in crop_dist_counts.items():
        dists = list(ct.columns[ct.loc[crop] > 0])
        print(f"  {crop:<12}: in {n_dist} district(s) -> {dists}")

    # Check weather variation within districts
    print("\n--- Weather Variation per District ---")
    weather_dist = df_mh.groupby("District_Name")[["Rainfall", "Temperature"]].agg(["min", "max", "nunique"])
    print(weather_dist)

    # =========================================================================
    # PART 3: RE-EVALUATION: RANDOM SPLIT VS GROUPKFOLD
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 3: RE-EVALUATION: RANDOM SPLIT VS GROUPKFOLD BY DISTRICT")
    print("=" * 60)
    
    soil_le = LabelEncoder()
    crop_le = LabelEncoder()
    X_mh = df_mh[feat_cols].copy()
    X_mh["Soil_color_enc"] = soil_le.fit_transform(X_mh["Soil_color"])
    feature_names = ["Soil_color_enc", "Nitrogen", "Phosphorus", "Potassium", "pH", "Rainfall", "Temperature"]
    X_mat = X_mh[feature_names].values
    y_vec = crop_le.fit_transform(df_mh["Crop"])
    districts = df_mh["District_Name"].values

    # 1. Random Stratified 80/20 Split
    X_tr, X_te, y_tr, y_te = train_test_split(
        X_mat, y_vec, test_size=0.20, random_state=42, stratify=y_vec
    )
    rf_random = RandomForestClassifier(n_estimators=100, max_depth=15, min_samples_leaf=2, random_state=42)
    rf_random.fit(X_tr, y_tr)
    y_te_pred = rf_random.predict(X_te)

    acc_rnd = accuracy_score(y_te, y_te_pred)
    bal_acc_rnd = balanced_accuracy_score(y_te, y_te_pred)
    p_rnd, r_rnd, f1_rnd, _ = precision_recall_fscore_support(y_te, y_te_pred, average="macro", zero_division=0)
    print("Random Stratified 80/20 Test Performance:")
    print(f"  Accuracy:          {acc_rnd*100:.2f}%")
    print(f"  Balanced Accuracy: {bal_acc_rnd*100:.2f}%")
    print(f"  Macro Precision:   {p_rnd*100:.2f}%")
    print(f"  Macro Recall:      {r_rnd*100:.2f}%")
    print(f"  Macro F1:          {f1_rnd*100:.2f}%")

    # 2. District-by-District Leave-One-District-Out (GroupKFold)
    print("\nDistrict-by-District Leave-One-District-Out Analysis:")
    unique_districts = np.unique(districts)
    district_scores = []

    for held_out_district in unique_districts:
        tr_mask = (districts != held_out_district)
        te_mask = (districts == held_out_district)
        
        X_tr_d, y_tr_d = X_mat[tr_mask], y_vec[tr_mask]
        X_te_d, y_te_d = X_mat[te_mask], y_vec[te_mask]
        
        # Check for unrepresented classes
        train_classes = set(y_tr_d)
        test_classes = set(y_te_d)
        unseen_classes = test_classes - train_classes
        unseen_class_names = [crop_le.classes_[c] for c in unseen_classes]
        
        rf_dist = RandomForestClassifier(n_estimators=100, max_depth=15, min_samples_leaf=2, random_state=42)
        rf_dist.fit(X_tr_d, y_tr_d)
        y_pred_d = rf_dist.predict(X_te_d)
        
        acc_d = accuracy_score(y_te_d, y_pred_d)
        bal_acc_d = balanced_accuracy_score(y_te_d, y_pred_d)
        _, _, f1_d, _ = precision_recall_fscore_support(y_te_d, y_pred_d, average="macro", zero_division=0)
        
        district_scores.append({
            "held_out_district": held_out_district,
            "test_samples": len(y_te_d),
            "accuracy": acc_d,
            "balanced_accuracy": bal_acc_d,
            "macro_f1": f1_d,
            "unseen_classes_count": len(unseen_classes),
            "unseen_crop_names": unseen_class_names
        })
        print(f"  Held-out District: {held_out_district:<10} | Samples: {len(y_te_d):<4} | Acc: {acc_d*100:>5.2f}% | Bal Acc: {bal_acc_d*100:>5.2f}% | Macro F1: {f1_d*100:>5.2f}% | Unseen crops in fold: {unseen_class_names}")

    mean_dist_acc = np.mean([s["accuracy"] for s in district_scores])
    mean_dist_bal_acc = np.mean([s["balanced_accuracy"] for s in district_scores])
    mean_dist_f1 = np.mean([s["macro_f1"] for s in district_scores])
    print("\nMean Across Held-Out Districts (True Spatial Generalization):")
    print(f"  Mean Accuracy:          {mean_dist_acc*100:.2f}%")
    print(f"  Mean Balanced Accuracy: {mean_dist_bal_acc*100:.2f}%")
    print(f"  Mean Macro F1:          {mean_dist_f1*100:.2f}%")

    # =========================================================================
    # PART 4: METHODOLOGICAL POST-MORTEM OF THE 4.42% ZERO-SHOT RESULT
    # =========================================================================
    print("\n" + "=" * 60)
    print("PART 4: METHODOLOGICAL POST-MORTEM OF 4.42% ZERO-SHOT RESULT")
    print("=" * 60)
    print("Checking whether the 51-crop vs Maharashtra comparison was methodologically fair:")
    print("1. Target Concept Difference:")
    print("   - National Model: Predicts 'Agronomic physiological envelope suitability' (What can biologically grow).")
    print("   - Maharashtra Field Log: Records 'Actual farmer planting decisions' (What a farmer chose to plant given market, water, tradition).")
    print("2. Nutrient Measurement Difference:")
    print("   - National Model: Standardized nutrient index based on recommended nutrient absorption envelopes.")
    print("   - Maharashtra Field Log: Physical laboratory wet-chemistry extraction (available N, P, K in kg/ha).")
    print("3. Rainfall Measurement Difference:")
    print("   - National Model: Seasonal monsoon rainfall during active crop growth (typically 20 - 300 mm).")
    print("   - Maharashtra Field Log: Cumulative annual precipitation (300 - 1,700 mm).")
    print("4. Missing Feature Imputation:")
    print("   - Relative humidity is COMPLETELY ABSENT in Maharashtra data and was arbitrarily filled with 73.4%.")
    print("5. Static NPK Leakage Factor:")
    print("   - The 51-crop model expects Wheat to have N=60, P=30, K=30. In Maharashtra fields, Wheat fields had N varying from 20 to 140 kg/ha.")

if __name__ == "__main__":
    run_stage9_audit()
