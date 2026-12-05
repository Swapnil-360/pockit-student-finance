# Data Dictionary & Dataset Audit — `Student_Spending_Survey_200_Responses.xlsx`

## 1. Dataset Metadata & Provenance Audit

| Attribute | Verified Value |
|---|---|
| **Filename** | `Student_Spending_Survey_200_Responses.xlsx` (Sheet 0) |
| **Original Source** | Kaggle dataset (`asifalidewan/student-spending-survey`), compiled from university student survey responses in Bangladesh |
| **Collection Dates (`Timestamp`)** | `2026-11-15 00:14:28` to `2026-11-23 14:18:32` (200 unique timestamps; 1 pair within <= 5s) |
| **Sample Size** | **200 records**, **24 raw columns** (22 predictive features + `Timestamp` + 1 target variable) |
| **Pipeline Input Features** | **24 features** (22 raw survey features + 2 engineered composite scores: `awareness_score`, `impulse_score`) |
| **Transformed Feature Dimension** | **34 features** after `ColumnTransformer` (`OneHotEncoder` on 5 nominal features + `StandardScaler` on 19 numeric/ordinal features) |
| **Missing Values** | **0** across all 24 columns |
| **Duplicate Rows** | **0** exact duplicates (and **0** duplicates when ignoring `Timestamp`) |
| **Target Distribution** | `Yes` (At Risk = 1): **133** (66.5%) · `No` (Safe = 0): **67** (33.5%) |
| **Age Range (`Age (Years)`)** | Min = 18, Max = 26, Mean = 21.76, Std = 1.86 (0 outliers outside 17–30) |
| **University Type Skew** | Private: **148 (74.0%)**, Public: **29 (14.5%)**, National University college: **23 (11.5%)** |
| **Living Arrangement Breakdown** | With family: **60 (30.0%)**, Mess-hostel: **59 (29.5%)**, Rented flat: **50 (25.0%)**, Hall: **31 (15.5%)** |
| **Gender Breakdown** | Male: **113 (56.5%)**, Female: **87 (43.5%)** |
| **Known Data Quirks** | (1) `Monthly rent/accommodation (Tk)` and `Money saved per month (Tk)` have mixed `str`/`int` `'0'` vs `0` values due to Excel type coercion; (2) Row #0 reports `With family`, `<5k` total funds, and `6–9k` rent (respondent contradiction); (3) `Money saved per month` and `Borrowed money` are retrospective indicators that correlate closely with the target. |

---

## 2. Complete Data Dictionary (24 Raw Columns + 2 Engineered Features)

| # | Raw Column Name | Role / Pipeline Name | Type | Allowed / Observed Values | Encoding / Preprocessing |
|---|---|---|---|---|---|
| 1 | `Timestamp` | Dropped identifier | `datetime64` | `2026-11-15` to `2026-11-23` | Dropped before modeling (`df.drop(columns=['Timestamp'])`) |
| 2 | `Gender` | Categorical nominal | `str` | `Male` (113), `Female` (87) | `OneHotEncoder(handle_unknown='ignore')` |
| 3 | `Age (Years)` | Numerical | `int64` | `18` – `26` | `StandardScaler()` |
| 4 | `Year of study` | Ordinal | `str` -> `int` | `1st year` (0), `2nd year` (1), `3rd year` (2), `4th year` (3), `Masters` (4) | `ORDINAL_MAPS` -> `StandardScaler()` |
| 5 | `University type` | Categorical nominal | `str` | `Private` (148), `Public` (29), `National University college` (23) | `OneHotEncoder(handle_unknown='ignore')` |
| 6 | `Where you live` | Categorical nominal | `str` | `With family` (60), `Mess-hostel` (59), `Rented flat` (50), `Hall` (31) | `OneHotEncoder(handle_unknown='ignore')` |
| 7 | `Total monthly money available (Tk)` | Ordinal | `str` -> `int` | `<5k` (0), `5–10k` (1), `10–15k` (2), `15–20k` (3), `>20k` (4) | Dash-normalized + `ORDINAL_MAPS` -> `StandardScaler()` |
| 8 | `Main source of money` | Categorical nominal | `str` | `Family` (103), `Tuition-job` (48), `Mixed` (43), `Loan` (6) | `OneHotEncoder(handle_unknown='ignore')` |
| 9 | `Do you earn your own income?` | Categorical nominal | `str` | `No` (123), `Yes` (77) | `OneHotEncoder(handle_unknown='ignore')` |
| 10 | `Monthly rent/accommodation (Tk)` | Ordinal | `object` -> `int` | `0` (0), `<3k` (1), `3–6k` (2), `6–9k` (3), `>9k` (4) | Cast `.astype(str)` + dash-normalized -> `StandardScaler()` |
| 11 | `Monthly food (Tk)` | Ordinal | `str` -> `int` | `<3k` (0), `3–5k` (1), `5–7k` (2), `>7k` (3) | Dash-normalized -> `StandardScaler()` |
| 12 | `Monthly transport (Tk)` | Ordinal | `str` -> `int` | `<1k` (0), `1–2k` (1), `2–3k` (2), `>3k` (3) | Dash-normalized -> `StandardScaler()` |
| 13 | `Monthly online shopping / eating-out / entertainment (Tk)` | Ordinal | `str` -> `int` | `<1k` (0), `1–2k` (1), `>2k` (2) | Dash-normalized -> `StandardScaler()` |
| 14 | `I track my spending` | Numerical Likert | `int64` | `1` (Never) to `5` (Always) | `StandardScaler()` |
| 15 | `Money saved per month (Tk)` | Ordinal | `object` -> `int` | `0` (0), `<500` (1), `500–1k` (2), `>1k` (3) | Cast `.astype(str)` + dash-normalized -> `StandardScaler()` |
| 16 | `Mobile banking use (bKash/Nagad/Rocket)` | Ordinal | `str` -> `int` | `Rarely` (0), `Weekly` (1), `Daily` (2) | `ORDINAL_MAPS` -> `StandardScaler()` |
| 17 | `Borrowed money from friends in last 3 months` | Ordinal | `str` -> `int` | `Never` (0), `1–2` (1), `3+` (2) | Dash-normalized -> `StandardScaler()` |
| 18 | `Awareness ... [I always know roughly how much money I have left.]` | `aware_balance` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 19 | `Awareness ... [I keep track of where most of my money goes each week.]` | `aware_weekly_track` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 20 | `Awareness ... [I check my balance/expenses before making non-essential purchases.]` | `aware_check_before_buy` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 21 | `Impulse buying ... [I often buy things on the spur of the moment without planning.]` | `impulse_spontaneous` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 22 | `Impulse buying ... [I find it hard to resist discounts, flash sales, or cravings.]` | `impulse_discounts` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 23 | `Impulse buying ... [I frequently regret unplanned purchases shortly after buying them.]` | `impulse_regret` | `int64` | Likert `1`–`5` | Renamed + `StandardScaler()` |
| 24 | `Do you often run out of money before the end of the month?` | **Target (`y`)** | `str` -> `int` | `Yes` -> `1` (At Risk, 133), `No` -> `0` (Safe, 67) | Binary target classification |
| E1 | *(Engineered)* `awareness_score` | `awareness_score` | `float64` | `mean(aware_balance, aware_weekly_track, aware_check_before_buy)` (`1.0`–`5.0`) | `StandardScaler()` |
| E2 | *(Engineered)* `impulse_score` | `impulse_score` | `float64` | `mean(impulse_spontaneous, impulse_discounts, impulse_regret)` (`1.0`–`5.0`) | `StandardScaler()` |

---

## 3. Five Genuine Raw Dataset Examples (Anonymized, `Timestamp` Omitted)

| Row | Gender | Age | Year | Uni Type | Living | Funds | Source | Rent | Food | Trans | Ent | Track | Saved | MFS | Borrowed | Aware (Avg) | Impulse (Avg) | Target |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **#0** | Male | 24 | 4th year | Private | With family | `<5k` | Family | `6–9k` | `3–5k` | `1–2k` | `1–2k` | 2 | `0` | Weekly | `3+` | 3.33 | 3.33 | **Yes** |
| **#1** | Male | 23 | 4th year | Private | Rented flat | `5–10k` | Family | `3–6k` | `<3k` | `<1k` | `<1k` | 2 | `0` | Daily | `Never` | 4.33 | 3.67 | **Yes** |
| **#2** | Male | 23 | 1st year | National Univ. | Hall | `15–20k` | Mixed | `3–6k` | `3–5k` | `>3k` | `>2k` | 4 | `<500` | Rarely | `3+` | 3.67 | 3.00 | **Yes** |
| **#3** | Male | 23 | 4th year | Private | Rented flat | `10–15k` | Family | `6–9k` | `<3k` | `<1k` | `>2k` | 3 | `500–1k` | Daily | `1–2` | 4.00 | 2.67 | **Yes** |
| **#4** | Male | 23 | 4th year | Private | Rented flat | `>20k` | Tuition-job | `>9k` | `3–5k` | `>3k` | `>2k` | 5 | `>1k` | Daily | `Never` | 3.67 | 3.00 | **No** |

