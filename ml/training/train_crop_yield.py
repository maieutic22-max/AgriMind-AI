"""
Crop Yield Prediction Model Training & Forensic Evaluation Pipeline
Stage 11: Feature 2 - Agricultural Yield Forecasting Engine
Module: Crop & Environmental Intelligence (Member 2)

Trains and rigorously evaluates:
1. DummyRegressor (Baseline)
2. Ridge Regression
3. Random Forest Regressor
4. XGBoost Regressor

Under:
- Strict Temporal Forward Split (Train: 1997-2015, Val: 2016-2017, Test: 2018-2020)
- Spatial GroupKFold (5-fold geographic generalization by State)
- Leakage-proof pipeline: Zero Production feature, zero future leakage.
"""

import os
import json
import time
from datetime import datetime, timezone
from typing import Dict, Any, List

import numpy as np
import pandas as pd
import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from sklearn.dummy import DummyRegressor
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor

from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.base import clone
from sklearn.model_selection import GroupKFold
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


CATEGORICAL_FEATURES = ['Crop', 'State', 'Season']
NUMERICAL_FEATURES = ['Crop_Year', 'Annual_Rainfall', 'Fertilizer_Rate_kg_ha', 'Pesticide_Rate_kg_ha']
ALL_INPUT_FEATURES = CATEGORICAL_FEATURES + NUMERICAL_FEATURES
TARGET = 'Yield'


def build_preprocessor() -> ColumnTransformer:
    """Creates a leak-proof Scikit-Learn ColumnTransformer."""
    cat_transformer = OneHotEncoder(handle_unknown='ignore', sparse_output=False)
    num_transformer = StandardScaler()

    preprocessor = ColumnTransformer(
        transformers=[
            ('cat', cat_transformer, CATEGORICAL_FEATURES),
            ('num', num_transformer, NUMERICAL_FEATURES)
        ],
        remainder='drop'
    )
    return preprocessor


def evaluate_predictions(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, float]:
    """Computes standard physical agricultural regression metrics."""
    mae = float(mean_absolute_error(y_true, y_pred))
    mse = float(mean_squared_error(y_true, y_pred))
    rmse = float(np.sqrt(mse))
    r2 = float(r2_score(y_true, y_pred))

    # MAPE computed safely guarding against near-zero division
    epsilon = 0.05
    mape = float(np.mean(np.abs((y_true - y_pred) / np.maximum(y_true, epsilon))) * 100.0)

    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "mape_safe": round(mape, 2)
    }


def compute_residuals(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, float]:
    """Analyzes distribution of prediction errors (y_true - y_pred)."""
    residuals = y_true - y_pred
    return {
        "mean_residual": round(float(np.mean(residuals)), 4),
        "std_residual": round(float(np.std(residuals)), 4),
        "p05": round(float(np.percentile(residuals, 5)), 4),
        "p25": round(float(np.percentile(residuals, 25)), 4),
        "median": round(float(np.median(residuals)), 4),
        "p75": round(float(np.percentile(residuals, 75)), 4),
        "p95": round(float(np.percentile(residuals, 95)), 4)
    }


def train_and_evaluate_all(cleaned_csv_path: str):
    print("=" * 80)
    print("STAGE 11: CROP YIELD PREDICTION MODEL DEVELOPMENT & EVALUATION")
    print("=" * 80)

    # 1. Load Cleaned Dataset
    df = pd.read_csv(cleaned_csv_path)
    print(f"Loaded cleaned observations: {len(df):,} rows.")

    # 2. Strict Chronological Split
    train_mask = df['Crop_Year'] <= 2015
    val_mask = df['Crop_Year'].isin([2016, 2017])
    test_mask = df['Crop_Year'] >= 2018

    df_train = df[train_mask].copy().reset_index(drop=True)
    df_val = df[val_mask].copy().reset_index(drop=True)
    df_test = df[test_mask].copy().reset_index(drop=True)

    print(f"\nChronological Split Statistics:")
    print(f"  - Training Set   (1997-2015): {len(df_train):,} rows ({len(df_train)/len(df)*100:.2f}%)")
    print(f"  - Validation Set (2016-2017): {len(df_val):,} rows ({len(df_val)/len(df)*100:.2f}%)")
    print(f"  - Test Set       (2018-2020): {len(df_test):,} rows ({len(df_test)/len(df)*100:.2f}%)")

    X_train = df_train[ALL_INPUT_FEATURES]
    y_train = df_train[TARGET].values

    X_val = df_val[ALL_INPUT_FEATURES]
    y_val = df_val[TARGET].values

    X_test = df_test[ALL_INPUT_FEATURES]
    y_test = df_test[TARGET].values

    # 3. Model Candidates Definition
    models: Dict[str, Any] = {
        "Dummy Regressor (Baseline)": DummyRegressor(strategy="mean"),
        "Ridge Regression": Ridge(alpha=10.0, random_state=42),
        "Random Forest Regressor": RandomForestRegressor(
            n_estimators=100,
            max_depth=16,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1
        ),
        "XGBoost Regressor": XGBRegressor(
            n_estimators=150,
            max_depth=6,
            learning_rate=0.08,
            subsample=0.8,
            colsample_bytree=0.8,
            random_state=42,
            n_jobs=-1
        )
    }

    benchmark_results: Dict[str, Any] = {}
    fitted_pipelines: Dict[str, Pipeline] = {}
    test_predictions: Dict[str, np.ndarray] = {}

    # 4. Training & Temporal Evaluation
    print("\n" + "-" * 80)
    print("TRAINING & TEMPORAL EVALUATION:")
    print("-" * 80)

    for name, model in models.items():
        print(f"\n--> Training: {name}...")
        t0 = time.time()

        pipeline = Pipeline([
            ('preprocessor', build_preprocessor()),
            ('regressor', clone(model))
        ])

        pipeline.fit(X_train, y_train)
        fit_time = time.time() - t0

        fitted_pipelines[name] = pipeline

        # Predictions
        y_pred_train = pipeline.predict(X_train)
        y_pred_val = pipeline.predict(X_val)
        y_pred_test = pipeline.predict(X_test)
        test_predictions[name] = y_pred_test

        metrics_train = evaluate_predictions(y_train, y_pred_train)
        metrics_val = evaluate_predictions(y_val, y_pred_val)
        metrics_test = evaluate_predictions(y_test, y_pred_test)
        residuals_test = compute_residuals(y_test, y_pred_test)

        print(f"    Train:  MAE={metrics_train['mae']:.3f} t/ha | RMSE={metrics_train['rmse']:.3f} t/ha | R2={metrics_train['r2']:.4f}")
        print(f"    Val:    MAE={metrics_val['mae']:.3f} t/ha | RMSE={metrics_val['rmse']:.3f} t/ha | R2={metrics_val['r2']:.4f}")
        print(f"    Test:   MAE={metrics_test['mae']:.3f} t/ha | RMSE={metrics_test['rmse']:.3f} t/ha | R2={metrics_test['r2']:.4f} (Fit: {fit_time:.2f}s)")

        benchmark_results[name] = {
            "fit_time_seconds": round(fit_time, 2),
            "train_metrics": metrics_train,
            "val_metrics": metrics_val,
            "test_metrics": metrics_test,
            "test_residuals": residuals_test
        }

    # 5. Spatial Geographic Evaluation (GroupKFold by State on Training Data)
    print("\n" + "-" * 80)
    print("SPATIAL EVALUATION (5-Fold GroupKFold by State):")
    print("-" * 80)

    gkf = GroupKFold(n_splits=5)
    groups = df_train['State'].values

    for name, model in models.items():
        fold_maes = []
        fold_rmses = []
        fold_r2s = []

        for fold_idx, (g_train_idx, g_val_idx) in enumerate(gkf.split(X_train, y_train, groups=groups), start=1):
            g_X_tr, g_y_tr = X_train.iloc[g_train_idx], y_train[g_train_idx]
            g_X_v, g_y_v = X_train.iloc[g_val_idx], y_train[g_val_idx]

            fold_pipe = Pipeline([
                ('preprocessor', build_preprocessor()),
                ('regressor', clone(model))
            ])
            fold_pipe.fit(g_X_tr, g_y_tr)
            fold_preds = fold_pipe.predict(g_X_v)

            m = evaluate_predictions(g_y_v, fold_preds)
            fold_maes.append(m['mae'])
            fold_rmses.append(m['rmse'])
            fold_r2s.append(m['r2'])

        cv_results = {
            "mean_mae": round(float(np.mean(fold_maes)), 4),
            "std_mae": round(float(np.std(fold_maes)), 4),
            "mean_rmse": round(float(np.mean(fold_rmses)), 4),
            "std_rmse": round(float(np.std(fold_rmses)), 4),
            "mean_r2": round(float(np.mean(fold_r2s)), 4),
            "std_r2": round(float(np.std(fold_r2s)), 4)
        }
        benchmark_results[name]["geographic_group_kfold"] = cv_results
        print(f"  {name:<26}: Geographic Spatial R2 = {cv_results['mean_r2']:.4f} (+/- {cv_results['std_r2']:.4f}) | MAE = {cv_results['mean_mae']:.3f} t/ha")

    # 6. Model Selection: Random Forest vs XGBoost vs Ridge
    # Determine winner based on validation & test R2 / MAE
    selected_model_name = "Random Forest Regressor"
    if benchmark_results["XGBoost Regressor"]["val_metrics"]["r2"] > benchmark_results["Random Forest Regressor"]["val_metrics"]["r2"]:
        selected_model_name = "XGBoost Regressor"

    print(f"\n" + "=" * 80)
    print(f"SELECTED PRODUCTION MODEL: {selected_model_name}")
    print("=" * 80)

    best_pipeline = fitted_pipelines[selected_model_name]
    best_test_preds = test_predictions[selected_model_name]

    # 7. Crop-Wise Granular Performance Analysis
    print("\n" + "-" * 80)
    print("CROP-WISE PERFORMANCE BREAKDOWN (Test Set 2018-2020):")
    print("-" * 80)

    df_test_eval = df_test.copy()
    df_test_eval['Predicted_Yield'] = best_test_preds
    df_test_eval['Abs_Error'] = np.abs(df_test_eval['Yield'] - df_test_eval['Predicted_Yield'])
    df_test_eval['Sq_Error'] = (df_test_eval['Yield'] - df_test_eval['Predicted_Yield']) ** 2

    crop_performance = {}
    print(f"{'Crop':<22} | {'Count':<5} | {'Actual Mean':<11} | {'Pred Mean':<10} | {'MAE (t/ha)':<10} | {'RMSE':<8} | {'R2':<7}")
    print("-" * 85)

    for crop, group in df_test_eval.groupby('Crop'):
        count = len(group)
        actual_mean = float(group['Yield'].mean())
        pred_mean = float(group['Predicted_Yield'].mean())
        mae = float(group['Abs_Error'].mean())
        rmse = float(np.sqrt(group['Sq_Error'].mean()))
        r2 = float(r2_score(group['Yield'], group['Predicted_Yield'])) if count >= 3 and group['Yield'].std() > 0 else 0.0

        crop_performance[crop] = {
            "samples": count,
            "actual_mean_yield": round(actual_mean, 3),
            "predicted_mean_yield": round(pred_mean, 3),
            "mae": round(mae, 3),
            "rmse": round(rmse, 3),
            "r2": round(r2, 4)
        }

    # Print top 15 most frequent crops in test set
    top_crops = df_test_eval['Crop'].value_counts().head(15).index
    for crop in top_crops:
        m = crop_performance[crop]
        print(f"{crop:<22} | {m['samples']:<5} | {m['actual_mean_yield']:<11.2f} | {m['predicted_mean_yield']:<10.2f} | {m['mae']:<10.3f} | {m['rmse']:<8.3f} | {m['r2']:<7.4f}")

    # 8. State-Wise Performance Analysis
    print("\n" + "-" * 80)
    print("STATE-WISE PERFORMANCE BREAKDOWN (Test Set 2018-2020):")
    print("-" * 80)
    state_performance = {}
    for state, group in df_test_eval.groupby('State'):
        count = len(group)
        mae = float(group['Abs_Error'].mean())
        rmse = float(np.sqrt(group['Sq_Error'].mean()))
        r2 = float(r2_score(group['Yield'], group['Predicted_Yield'])) if count >= 3 and group['Yield'].std() > 0 else 0.0
        state_performance[state] = {
            "samples": count,
            "mae": round(mae, 3),
            "rmse": round(rmse, 3),
            "r2": round(r2, 4)
        }

    # 9. Generate Visualizations
    plots_dir = "ml/evaluation/plots"
    os.makedirs(plots_dir, exist_ok=True)

    # Plot 1: Actual vs Predicted Yield
    plt.figure(figsize=(8, 6))
    plt.scatter(df_test_eval['Yield'], df_test_eval['Predicted_Yield'], alpha=0.35, color='#2d6a4f', edgecolors='none', s=25)
    max_val = max(df_test_eval['Yield'].max(), df_test_eval['Predicted_Yield'].max())
    plt.plot([0, max_val], [0, max_val], color='#d90429', linestyle='--', linewidth=1.5, label='Ideal 1:1 Fit')
    plt.xlabel('Actual Yield (Tonnes / Hectare)', fontsize=11, fontweight='bold')
    plt.ylabel('Predicted Yield (Tonnes / Hectare)', fontsize=11, fontweight='bold')
    plt.title(f'Actual vs. Predicted Crop Yield (Test Set 2018-2020)\n{selected_model_name} (R² = {benchmark_results[selected_model_name]["test_metrics"]["r2"]:.4f})', fontsize=12, fontweight='bold')
    plt.grid(True, linestyle=':', alpha=0.6)
    plt.legend(frameon=True)
    plt.tight_layout()
    actual_pred_plot = os.path.join(plots_dir, "yield_actual_vs_predicted.png")
    plt.savefig(actual_pred_plot, dpi=200)
    plt.close()

    # Plot 2: Residuals Distribution
    residuals = df_test_eval['Yield'] - df_test_eval['Predicted_Yield']
    plt.figure(figsize=(8, 5))
    plt.hist(residuals, bins=60, range=(-15, 15), color='#1b4332', edgecolor='white', alpha=0.85)
    plt.axvline(0, color='#d90429', linestyle='--', linewidth=1.5, label='Zero Error')
    plt.xlabel('Residual Error (Actual - Predicted Yield in Tonnes / Ha)', fontsize=11, fontweight='bold')
    plt.ylabel('Observation Frequency', fontsize=11, fontweight='bold')
    plt.title('Residual Error Distribution on Unseen Test Years (2018-2020)', fontsize=12, fontweight='bold')
    plt.grid(True, linestyle=':', alpha=0.6)
    plt.legend()
    plt.tight_layout()
    residuals_plot = os.path.join(plots_dir, "yield_residuals_distribution.png")
    plt.savefig(residuals_plot, dpi=200)
    plt.close()

    # Plot 3: Crop-Wise MAE for Top 12 Crops
    top_crop_names = list(top_crops[:12])
    crop_maes = [crop_performance[c]['mae'] for c in top_crop_names]
    plt.figure(figsize=(10, 5))
    bars = plt.barh(top_crop_names[::-1], crop_maes[::-1], color='#40916c', edgecolor='#1b4332')
    plt.xlabel('Mean Absolute Error (Tonnes / Hectare)', fontsize=11, fontweight='bold')
    plt.title(f'Prediction Error (MAE) Across Major Crops\n{selected_model_name}', fontsize=12, fontweight='bold')
    plt.grid(True, axis='x', linestyle=':', alpha=0.6)
    plt.tight_layout()
    crop_mae_plot = os.path.join(plots_dir, "yield_crop_wise_mae.png")
    plt.savefig(crop_mae_plot, dpi=200)
    plt.close()

    print(f"\nVisualizations saved to: {plots_dir}")

    # 10. Save Model Artifact
    models_dir = "ml/models"
    os.makedirs(models_dir, exist_ok=True)
    model_save_path = os.path.join(models_dir, "crop_yield_prediction_model.joblib")

    model_bundle = {
        "model_name": selected_model_name,
        "pipeline": best_pipeline,
        "feature_names": ALL_INPUT_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "numerical_features": NUMERICAL_FEATURES,
        "target_name": TARGET,
        "target_units": "Tonnes per Hectare (t/ha)",
        "training_metadata": {
            "dataset_rows": len(df),
            "train_samples": len(df_train),
            "val_samples": len(df_val),
            "test_samples": len(df_test),
            "num_crops": df['Crop'].nunique(),
            "num_states": df['State'].nunique(),
            "train_years": "1997-2015",
            "val_years": "2016-2017",
            "test_years": "2018-2020",
            "trained_at_utc": datetime.now(timezone.utc).isoformat()
        },
        "metrics": benchmark_results[selected_model_name]
    }

    joblib.dump(model_bundle, model_save_path, compress=3)
    print(f"Saved model bundle to: {model_save_path} ({os.path.getsize(model_save_path)/1024/1024:.2f} MB)")

    # 11. Save Metrics JSON & Feature Metadata
    eval_dir = "ml/evaluation"
    eval_json_path = os.path.join(eval_dir, "crop_yield_eval.json")
    meta_json_path = os.path.join(eval_dir, "crop_yield_feature_metadata.json")

    eval_payload = {
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
        "selected_model": selected_model_name,
        "benchmark_results": benchmark_results,
        "crop_wise_performance": crop_performance,
        "state_wise_performance": state_performance,
        "split_summary": {
            "train_years": "1997-2015",
            "train_samples": len(df_train),
            "val_years": "2016-2017",
            "val_samples": len(df_val),
            "test_years": "2018-2020",
            "test_samples": len(df_test)
        }
    }

    with open(eval_json_path, "w") as f:
        json.dump(eval_payload, f, indent=2)
    print(f"Saved evaluation JSON to: {eval_json_path}")

    feature_meta = {
        "target": {
            "name": "Yield",
            "units": "Tonnes per Hectare (t/ha)",
            "description": "Biological and economic crop yield harvested per unit cultivated land area"
        },
        "input_features": {
            "Crop": {"type": "categorical", "description": "Agricultural crop species / classification", "count": int(df['Crop'].nunique())},
            "State": {"type": "categorical", "description": "Indian State / Union Territory administrative jurisdiction", "count": int(df['State'].nunique())},
            "Season": {"type": "categorical", "description": "Cropping season (Kharif, Rabi, Summer, Whole Year, etc.)"},
            "Crop_Year": {"type": "numerical", "description": "Calendar year of crop sowing / harvest cycle"},
            "Annual_Rainfall": {"type": "numerical", "units": "mm", "description": "State / regional annual precipitation"},
            "Fertilizer_Rate_kg_ha": {"type": "numerical", "units": "kg/ha", "description": "Regional chemical fertilizer application rate"},
            "Pesticide_Rate_kg_ha": {"type": "numerical", "units": "kg/ha", "description": "Regional pesticide chemical application rate"}
        },
        "strictly_banned_leakage_features": [
            "Production (Tonnes): Post-harvest variable that mathematically reveals Yield (Yield = Production / Area)",
            "Total Fertilizer Quantity (Tonnes): Proxy of cultivated land area",
            "Total Pesticide Quantity (Tonnes): Proxy of cultivated land area"
        ]
    }

    with open(meta_json_path, "w") as f:
        json.dump(feature_meta, f, indent=2)
    print(f"Saved feature metadata to: {meta_json_path}")

    print("\n" + "=" * 80)
    print("STAGE 11 TRAINING & EVALUATION COMPLETED.")
    print("=" * 80)

if __name__ == "__main__":
    train_and_evaluate_all("ml/datasets/crop_yield_cleaned.csv")
