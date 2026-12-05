# ML Model Audit & Reproducible Evaluation — POCKIT

## 1. Production Model Verification (`backend/financial_risk_model.pkl`)
- **Verified Pipeline Artifact:** `sklearn.pipeline.Pipeline` containing `ColumnTransformer('pre')` (`OneHotEncoder(handle_unknown='ignore')` on 5 nominal features + `StandardScaler` on 19 ordinal/numeric features -> 34 transformed dimensions) and `GradientBoostingClassifier(n_estimators=100, max_depth=3, learning_rate=0.05, random_state=42)`.
- **Input Schema:** 24 columns matching `col_order` in `backend/pipeline_service.py` (exact match with `saved_model.feature_names_in_`).
- **Notebook Alignment (`machine-learning-project.ipynb` vs `backend/train_model.py`):** Exact parity on preprocessing, `ORDINAL_MAPS`, `normalize_dashes()`, `awareness_score`, `impulse_score`, and classifier hyperparameters. Production training fits on all 200 rows; generalization metrics below are reproduced from out-of-fold 5-Fold Stratified Cross-Validation (`n_splits=5, shuffle=True, random_state=42`) plus an 80/20 stratified holdout check (`n=40`).

---

## 2. Out-of-Fold Model Comparison (n = 200, 5-Fold Stratified CV)

| Model | Accuracy | Precision (Risk) | Recall (Risk) | F1 (Risk) | Macro F1 | ROC-AUC | PR-AUC | Confusion `[[TN, FP], [FN, TP]]` | Cost (`5·FN + FP`) |
|---|---:|---:|---:|---:|---:|---:|---:|---|---:|
| **Non-ML Budget Rule** | 0.8450 | 0.8864 | 0.8797 | 0.8830 | 0.8267 | — | — | `[[52, 15], [16, 117]]` | 95 |
| **Logistic Regression** | 0.8550 | 0.8881 | 0.8947 | 0.8914 | 0.8367 | 0.8943 | 0.9479 | `[[52, 15], [14, 119]]` | **85** |
| **Decision Tree (depth=4)** | 0.8000 | 0.8550 | 0.8421 | 0.8485 | 0.7772 | 0.8198 | 0.8642 | `[[48, 19], [21, 112]]` | 124 |
| **Random Forest (200 trees)** | 0.8350 | 0.8676 | 0.8872 | 0.8773 | 0.8127 | 0.9006 | 0.9462 | `[[49, 18], [15, 118]]` | 93 |
| **SVM (RBF Kernel)** | 0.8500 | 0.8872 | 0.8872 | 0.8872 | 0.8317 | 0.9023 | 0.9436 | `[[52, 15], [15, 118]]` | 90 |
| **Gradient Boosting (t=0.50)** | 0.8400 | 0.8915 | 0.8647 | 0.8779 | 0.8230 | **0.9034** | 0.9473 | `[[53, 14], [18, 115]]` | 104 |
| **Gradient Boosting (t=0.40)** | 0.8350 | 0.8571 | **0.9023** | 0.8791 | 0.8096 | **0.9034** | 0.9473 | `[[47, 20], [13, 120]]` | **85** |
| *80/20 Holdout GB (n=40)* | 0.8500 | 0.8889 | 0.8889 | 0.8889 | 0.8291 | 0.8547 | 0.8901 | `[[10, 3], [3, 24]]` | 18 |

> *Note on Notebook vs OOF ROC-AUC:* `machine-learning-project.ipynb` reports fold-mean `cross_validate` ROC-AUC (`0.9105` for Gradient Boosting); concatenating all 200 out-of-fold probabilities via `cross_val_predict` yields `0.9034`. Both confirm Gradient Boosting ranks highest on ROC-AUC among the five ML models.

---

## 3. Why Error Costs Are Asymmetric (`FN` vs `FP`)
- **False Negative (`FN`, missed high-risk student):** A student genuinely heading toward month-end cash depletion receives a reassuring "Low Risk" indicator, continues normal discretionary spending, and runs out of food/rent money mid-month (forcing emergency borrowing or skipped meals).
- **False Positive (`FP`, conservative false alarm):** A safe student receives a gentle caution advisory to review discretionary spending; because POCKIT **never locks funds or blocks transactions**, the student simply inspects their deterministic daily safe balance and dismisses the advisory.
- **Cost-Aware Decision (`5·FN + FP`):** Under a 5:1 asymmetric cost matrix, lowering the Gradient Boosting warning threshold from `0.50` to `0.40` cuts missed high-risk cases from **18 to 13** (`Recall: 86.5% -> 90.2%`) and lowers total cost from **104 to 85**.

---

## 4. Leakage & Retrospective Proxy Ablation
Two survey columns (`Money saved per month (Tk)` and `Borrowed money from friends in last 3 months`) reflect outcomes closely tied to whether a student ran out of money. Removing both columns under identical 5-Fold Stratified CV:
- **Gradient Boosting (No Savings/Borrowing Proxies):** Accuracy = **0.8000**, F1 = **0.8540**, ROC-AUC = **0.8435**, PR-AUC = **0.8879**, `[[43, 24], [16, 117]]`.
- **Logistic Regression (No Savings/Borrowing Proxies):** Accuracy = **0.8000**, F1 = **0.8551**, ROC-AUC = **0.8504**, PR-AUC = **0.9087**, `[[42, 25], [15, 118]]`.
- **Interpretation:** Savings & borrowing carry ~4% accuracy lift, while living setup, tracking discipline, food spend, and Likert behavioral scores still retain strong predictive signal (`0.84–0.85` ROC-AUC).

---

## 5. Top Features (Permutation ROC-AUC Drop on Held-Out Split & Gini Importance)

| Rank | Raw Feature (Permutation Audit) | Mean ROC-AUC Drop | Top Transformed Feature (Full GB Gini) | Importance |
|---|---|---:|---|---:|
| 1 | `Money saved per month (Tk)` | 0.1790 | `num__Money saved per month (Tk)` | 0.5746 |
| 2 | `I track my spending` | 0.0267 | `num__Borrowed money from friends in last 3 months` | 0.0540 |
| 3 | `Borrowed money from friends in last 3 months` | 0.0247 | `num__I track my spending` | 0.0447 |
| 4 | `Monthly food (Tk)` | 0.0199 | `num__awareness_score` | 0.0421 |
| 5 | `awareness_score` | 0.0162 | `cat__Where you live_With family` | 0.0388 |
| 6 | `Where you live` | 0.0050 | `num__Monthly food (Tk)` | 0.0357 |

---

## 6. Subgroup Fairness Audit (OOF Gradient Boosting)

| Subgroup Category | Group | n | Actual Risk Rate | Predicted Risk Rate | Accuracy | Recall (At Risk) | Precision | ROC-AUC |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Gender | Female | 87 | 62.1% | 64.4% | 81.6% | 87.0% | 83.9% | 0.886 |
| Gender | Male | 113 | 69.9% | 64.6% | 85.8% | 86.1% | 93.2% | 0.923 |
| University | Private | 148 | 68.2% | 64.9% | 83.1% | 85.2% | 89.6% | 0.904 |
| University | Public | 29 | 51.7% | 58.6% | 86.2% | 93.3% | 82.4% | 0.895 |
| University | National Univ. | 23 | 73.9% | 69.6% | 87.0% | 88.2% | 93.8% | 0.902 |
| Living | Hall | 31 | 58.1% | 64.5% | 93.5% | 100.0% | 90.0% | 0.992 |
| Living | Mess-hostel | 59 | 78.0% | 71.2% | 86.4% | 87.0% | 95.2% | 0.883 |
| Living | Rented flat | 50 | 70.0% | 70.0% | 80.0% | 85.7% | 85.7% | 0.891 |
| Living | With family | 60 | 56.7% | 53.3% | 80.0% | 79.4% | 84.4% | 0.867 |

---

## 7. Twelve Genuine Prediction & Error Examples (Gradient Boosting OOF)

| Row ID | Profile Snapshot (Anonymized) | Saved | Borrowed | Aware / Impulse | Actual | Pred (Prob) | Type & Error Reason |
|---:|---|---|---|---|---|---|---|
| **#11** | Female, 23, Private, With family, >20k, Ent >2k | `>1k` | `1–2` | 5.00 / 3.00 | Yes | No (0.205) | **FN:** High savings (`>1k`) & `>20k` masked high entertainment (`>2k`) + borrowing |
| **#17** | Male, 22, Private, With family, <5k, Track 3 | `500–1k` | `Never` | 2.00 / 4.33 | Yes | No (0.212) | **FN:** Moderate savings hid severe impulse score (`4.33`) + `<5k` pool |
| **#19** | Female, 20, Public, With family, 5–10k, Track 4 | `500–1k` | `1–2` | 3.00 / 2.00 | Yes | No (0.464) | **FN:** Near-boundary (`0.464`); caught if threshold tuned to `0.40` |
| **#40** | Female, 23, Private, With family, 5–10k, Track 4 | `>1k` | `Never` | 3.33 / 2.00 | Yes | No (0.066) | **FN:** Strong self-reported tracking & savings despite running out |
| **#42** | Male, 22, Private, Mess-hostel, 10–15k, Track 3 | `>1k` | `Never` | 4.00 / 3.00 | Yes | No (0.277) | **FN:** Saved `>1k` yet experienced unexpected mess/personal shortfall |
| **#58** | Female, 22, Private, Rented flat, 10–15k, Rent 3–6k | `>1k` | `Never` | 4.67 / 3.67 | Yes | No (0.136) | **FN:** Saved `>1k` overpowered elevated impulse score (`3.67`) |
| **#15** | Female, 24, Private, With family, <5k, Track 2 | `500–1k` | `Never` | 2.00 / 3.00 | No | Yes (0.882) | **FP:** Low funds (`<5k`) & low tracking (`2`) triggered risk, yet family buffered expenses |
| **#16** | Female, 21, Private, Rented flat, 15–20k, Track 1 | `0` | `Never` | 1.00 / 3.00 | No | Yes (0.971) | **FP:** Zero savings & `>7k` food looked risky, but high allowance covered bills |
| **#53** | Male, 19, Public, Mess-hostel, 15–20k, Borrowed 1–2 | `500–1k` | `1–2` | 3.33 / 4.00 | No | Yes (0.903) | **FP:** High impulse (`4.0`) + borrowing triggered warning, yet stayed within budget |
| **#78** | Female, 21, Private, With family, 10–15k, Track 2 | `<500` | `1–2` | 3.00 / 2.67 | No | Yes (0.991) | **FP:** Small savings (`<500`) + borrowing (`1–2`) signaled risk despite safe finish |
| **#0** | Male, 24, Private, With family, <5k, Track 2 | `0` | `3+` | 3.33 / 3.33 | Yes | Yes (0.990) | **TP:** Zero savings, repeated borrowing (`3+`), low tracking |
| **#4** | Male, 23, Private, Rented flat, >20k, Track 5 | `>1k` | `Never` | 3.67 / 3.00 | No | No (0.062) | **TN:** Independent tuition income, high tracking (`5`), strong savings (`>1k`) |

