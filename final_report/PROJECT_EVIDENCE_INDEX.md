# Project Evidence Index & Deliverables Verification — POCKIT

## 1. Verified Project Links & Availability Table

| Resource | Description | URL / Location | Availability / Verified Status |
|---|---|---|---|
| **GitHub Repository** | Full source code (Expo Mobile App, FastAPI Backend, Admin Panel, ML Training & Notebook) | https://github.com/Swapnil-360/pockit-student-finance | **Live (`200 OK`)** — Checked Dec 2026 |
| **Live Web / API Landing** | Public SEO landing page & FastAPI service (Render Cloud) | https://pockit-backend-eppq.onrender.com/ | **Live (`200 OK`)** |
| **Backend Health & ML Check** | Verifies live `financial_risk_model.pkl` loading (`model_loaded: true`) | https://pockit-backend-eppq.onrender.com/health | **Live (`200 OK`)** |
| **OpenAPI Swagger Docs** | Interactive API documentation (`55+` endpoints) | https://pockit-backend-eppq.onrender.com/docs | **Live (`200 OK` via Render)** |
| **Direct APK & Referral Page** | Direct Android APK download portal with referral attribution (`/download?ref=`) | https://pockit-backend-eppq.onrender.com/download | **Live (`200 OK`)** |
| **GitHub Releases APK** | Base APK binary (`pockit-v2.1.0.apk`, auto-updated to `v2.1.1` via EAS OTA) | https://github.com/Swapnil-360/pockit-student-finance/releases/latest | **Live (`200 OK`)** |
| **Admin Control Panel** | React + Vite + Tailwind admin dashboard (Vercel) | https://pockit.mrswapnil.me | **Live (`200 OK`)** |
| **Privacy Policy** | Public privacy & account-deletion disclosure | https://pockit-backend-eppq.onrender.com/privacy | **Live (`200 OK`)** |
| **ML Model Source & Artifact** | Training script, notebook & serialized `GradientBoostingClassifier` pipeline | `backend/train_model.py`, `backend/financial_risk_model.pkl`, `machine-learning-project.ipynb` | **Verified in Repo** |
| **Survey Dataset** | 200 Bangladeshi university student spending survey responses | `Student_Spending_Survey_200_Responses.xlsx` | **Verified in Repo** |
| **Google Play Store** | Play Store distribution listing | — | **Not Published** *(Checklist in `docs/PLAY_STORE_CHECKLIST.md`; currently distributed via GitHub APK + EAS OTA)* |
| **Demo Video** | Recorded walkthrough video | — | **Not Available in Repo** *(To be added by group if required by submission)* |

---

## 2. Actual Application Feature Implementation Audit

| # | Feature | Implementation Evidence (Source Files) | Status |
|---|---|---|---|
| 1 | **Safe Daily Spending Limit** | `backend/pipeline_service.py` (`daily_safe`), `mobile-app/src/screens/HomeScreen.tsx` | **Implemented and Verified** |
| 2 | **Three-Bucket Financial Calculation** | `backend/pipeline_service.py` (Fixed Obligations, Protected Savings, Variable Pool) | **Implemented and Verified** |
| 3 | **Hybrid ML Financial Risk Prediction** | `backend/train_model.py`, `backend/financial_risk_model.pkl`, `backend/pipeline_service.py`, `RiskDetailsModal.tsx` | **Implemented and Verified** |
| 4 | **Expense & Multi-Source Income Tracking** | `LogExpenseModal.tsx`, `AddIncomeModal.tsx`, `QuickActionModal.tsx` (incl. bKash/Nagad SMS parser), `backend/main.py` | **Implemented and Verified** |
| 5 | **Payment Channel Tags** (`Cash`, `bKash`, `Nagad`, `Rocket`, `Bank`) | `LogExpenseModal.tsx`, `CalendarLedgerScreen.tsx`, `backend/database.py` | **Implemented and Verified** |
| 6 | **Monthly Expense Dashboard & 7-Day Chart** | `HomeScreen.tsx`, `SpendingActivityChart.tsx`, `MonthlyReportModal.tsx` | **Implemented and Verified** |
| 7 | **Rent & Mess Management** | `HomeScreen.tsx`, `ProfileScreen.tsx`, `backend/database.py` (`fixed_obligations_spent`) | **Implemented and Verified** |
| 8 | **Mess Meal & Refund Tracking** | `MessMealTrackerModal.tsx`, `backend/database.py` (`get_mess_summary`, `mess_advance_by_month`) | **Implemented and Verified** |
| 9 | **Dream Goal Vault & Savings Sweep** | `GoalsScreen.tsx`, `CreateGoalModal.tsx`, `BoostGoalModal.tsx`, `LeftoverSweepModal.tsx` | **Implemented and Verified** |
| 10 | **Savings Protection & Overdraft Detection** | `TargetSavingsModal.tsx`, `pipeline_service.py` (`dipping_into_savings`) | **Implemented and Verified** |
| 11 | **Smart Coach (Bilingual Mentor)** | `AiCoachScreen.tsx`, `backend/gemini_advisor.py` (with rule fallback) | **Implemented and Verified** |
| 12 | **Purchase Decision Simulator ("Ask AI Before I Buy")** | `AiCoachScreen.tsx`, `backend/main.py` (`/api/ai-coach/simulate`) | **Implemented and Verified** |
| 13 | **Bilingual Support (English & বাংলা)** | `mobile-app/src/constants/translations.ts`, `ProfileScreen.tsx`, `gemini_advisor.py` | **Implemented and Verified** |
| 14 | **Notifications & Daily Risk Alerts** | `NotificationsModal.tsx`, `notifications.ts` (daily 1/day risk dedup, payment & daily reminders) | **Implemented and Verified** |
| 15 | **User Profile, Rollover, PIN & Referrals** | `ProfileScreen.tsx`, `NewMonthRolloverModal.tsx`, `PinLockScreen.tsx`, `backend/main.py` | **Implemented and Verified** |

---

## 3. Evidence Gaps & Manual Team Verification Checklist

### Evidence Gaps (Disclosed Honestly)
1. **Live Longitudinal Retraining Cohort:** While `month_end_checkins` and `/api/month-end-checkin` exist in production, an accumulated multi-month real student longitudinal dataset has not yet been retrained into a new `.pkl` checkpoint.
2. **Play Store & Demo Video:** Not yet published; APK distributed via GitHub Releases + Expo EAS OTA (`preview` and `production` channels).
3. **Dataset Provenance:** `Student_Spending_Survey_200_Responses.xlsx` originates from a Kaggle student survey dataset (`asifalidewan/student-spending-survey`, `n = 200`), skewed toward Private university students (`74%`). It is **real survey self-report data**, distinct from the app's **Demo/Guest** UI accounts (`demo_student_001`, Guest).
4. **Live Gemini LLM Coaching Key:** Live Gemini coaching requires `GEMINI_API_KEY` on Render; when absent or rate-limited, `gemini_advisor.py` falls back deterministically to `get_local_fallback_advice()`.

### Mandatory Team Manual Verification & Viva Preparation
- **Group Metadata on Cover Page (Populated):**
  1. `22235103183` — **Md. Miftahur Rahman Swapnil** (`51/2`)
  2. `22235103194` — **Md. Asif Ali** (`51/2`)
  3. `22235103214` — **Md. Jahidul Kamal Islam** (`51/2`)
  *(Submitted to Fateha Jannat Ayrin, Lecturer, Department of CSE, BUBT — CSE 465 Machine Learning, December 5, 2026)*
- **Viva Topics Every Team Member Must Explain:**
  1. Why a **2:1 imbalanced (`133 Yes / 67 No`)** survey requires Precision, Recall, ROC-AUC, PR-AUC, and asymmetric error cost (`5·FN + FP`) instead of Accuracy alone.
  2. Why `Non-ML Budget Rule` already achieves `84.5%` accuracy, why `Logistic Regression` gets `85.5%`, and why `Gradient Boosting` (`0.9034` OOF ROC-AUC, `0.9105` fold-mean) + threshold tuning (`t = 0.40` -> `90.2%` Recall) was chosen alongside the deterministic Three-Bucket engine.
  3. The difference between the **deterministic financial math** (`Spendable_Pool / Days_Left`), the **ML model** (`predict_proba` on 24 features), and the **Gemini/fallback narrative coach** (explanation only, zero arithmetic).
  4. Limitations: `n = 200` sample size, 74% Private university bias, and `4%` accuracy contribution from retrospective savings/borrowing proxy variables.

