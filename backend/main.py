"""
FastAPI Server for Student Financial Management & Risk Warning System (শিক্ষার্থীর অর্থ ব্যবস্থাপনা).
Integrates:
- User Authentication (Registration, Login, 1-Click Instant Demo, Password Reset)
- App Lock PIN Security (4-Digit Hash Verification)
- Baseline Student Profile & Likert Habit Assessment
- Multi-Source Income Inflow Tracking (Family, Tuition, Freelance, Scholarship, Gift/Other)
- Real-Time Calendar & Dynamic Ledger (1st to 28th/30th/31st Cashflow Tracking)
- Hybrid Dynamic ML Inference (Gradient Boosting Pipeline from financial_risk_model.pkl)
- Real-Time Daily Safe-to-Spend Projections: (Monthly Funds Added - Fixed Rent - Total Spent) / Days Remaining
- Freemium + Pro AI Subscription Engine (Tk 50/Month with bKash/Nagad verification & Demo Toggle)
- Bilingual Gemini 2.5 Flash Financial Coach & Pre-Purchase Impact Simulator ("Ask AI Before I Buy")
- Monthly Archive Engine & Retraining Dataset Check-In (Exact 24-Column Schema)
"""

from contextlib import asynccontextmanager
import base64
import hashlib
import hmac
import html as html_lib
import io
import json
import os
import time
import uuid
from typing import Any, Dict, List, Optional
import pandas as pd
from fastapi import FastAPI, Header, HTTPException, Query, Response
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from config import PORT, HOST, ENVIRONMENT, MODEL_PATH
from database import db
from admin_routes import router as admin_router
from models import (
    UserRegisterRequest,
    UserLoginRequest,
    GoogleAuthRequest,
    ApplyReferralRequest,
    UpdateProfileRequest,
    BudgetBaselineUpdateRequest,
    UpdateTargetSavingsRequest,
    AvatarUploadRequest,
    AvatarUploadResponse,
    AuthResponse,
    UserData,
    BaselineProfileRequest,
    ProfileResponse,
    ExpenseCreateRequest,
    ExpenseItem,
    IncomeCreateRequest,
    IncomeItem,
    CalendarLedgerResponse,
    SubscriptionTrxRequest,
    SubscriptionStatusResponse,
    DemoProToggleRequest,
    SetPinRequest,
    VerifyPinRequest,
    ForgotPasswordRequest,
    MonthlyArchiveItem,
    DashboardResponse,
    RiskScoreSummary,
    AiCoachRequest,
    AiCoachResponse,
    AskCoachRequest,
    AskCoachResponse,
    PurchaseSimulationRequest,
    PurchaseSimulationResponse,
    MonthEndCheckinRequest,
    MonthEndCheckinResponse,
    SavingsGoalModel,
    CreateGoalRequest,
    BoostGoalRequest,
    SweepLeftoverRequest,
    ToggleGoalPauseRequest,
    # Monthly Statement & Executive Report
    MonthlyReportResponse,
    # Campus Peer Debts & Mess Meals
    PeerDebtCreateRequest,
    PeerDebtItem,
    PeerDebtSummaryResponse,
    MessMealLogRequest,
    MessMealRateUpdateRequest,
    MessTotalMealsUpdateRequest,
    MessAdvanceUpdateRequest,
    MessToggleRequest,
    MessSummaryResponse,
    MonthRolloverStatusResponse,
    MonthRolloverApplyRequest,
    # Legacy / Compatibility schemas
    StudentInput,
    RiskPredictionResponse,
    FeedbackRequest,
    FeedbackResponse
)
from pipeline_service import pipeline_service
from gemini_advisor import (
    generate_gemini_advice,
    get_daily_coaching,
    simulate_purchase_advice,
    ask_smart_coach
)
from feedback_store import feedback_store

_USER_TOKEN_SECRET = (
    os.getenv("USER_TOKEN_SECRET")
    or os.getenv("ADMIN_JWT_SECRET")
    or "pockit-user-token-secret-2026"
).encode("utf-8")


def create_user_token(user_id: str, ttl_seconds: int = 86400 * 30) -> str:
    payload = json.dumps({"uid": user_id, "exp": int(time.time()) + ttl_seconds})
    b64 = base64.urlsafe_b64encode(payload.encode("utf-8")).decode("utf-8")
    sig = hmac.new(_USER_TOKEN_SECRET, b64.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def verify_user_token(token: str) -> Optional[str]:
    try:
        b64, sig = token.split(".", 1)
        expected = hmac.new(_USER_TOKEN_SECRET, b64.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(b64.encode("utf-8")).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return str(data.get("uid") or "")
    except Exception:
        return None


def verify_optional_user_ownership(target_user_id: str, authorization: Optional[str]) -> None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return
    token = authorization.split(" ", 1)[1].strip()
    if not token or token.startswith("token_"):
        return
    token_uid = verify_user_token(token)
    if not token_uid:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    if token_uid != target_user_id:
        raise HTTPException(status_code=403, detail="Forbidden: token does not match requested user.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Initializing Student Financial Risk ML Backend...")
    pipeline_service._ensure_model_loaded()
    yield
    print("Shutting down backend...")


app = FastAPI(
    title="Student Financial Management & Risk Warning API",
    description="FastAPI service for student budgeting, dynamic ML risk warning, multi-source income, and Gemini 2.5 Flash coaching",
    version="2.1.2",
    lifespan=lifespan
)

# Enable CORS for cross-platform Expo React Native mobile apps
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def sync_version_middleware(request, call_next):
    response = await call_next(request)
    if request.method in ("POST", "PUT", "DELETE", "PATCH") and response.status_code < 400:
        if request.url.path.startswith("/api/"):
            db.bump_user_data_version()
    return response

app.include_router(admin_router)


# --- 1. SYSTEM HEALTH & METADATA ---
@app.get("/api")
def read_api_root():
    return {
        "system": "Student Financial Management & Risk Warning System (শিক্ষার্থীর অর্থ ব্যবস্থাপনা)",
        "version": "2.1.2",
        "status": "online",
        "docs": "/docs"
    }


@app.get("/health")
def health_check():
    model_ready = pipeline_service.model is not None
    return {
        "status": "healthy",
        "model_loaded": model_ready,
        "model_file_exists": MODEL_PATH.exists()
    }


@app.get("/schema-options")
def get_schema_options():
    """Returns bilingual metadata and options for the Onboarding wizard."""
    return {
        "steps": [
            {
                "step": 1,
                "title_en": "Student Demographics",
                "title_bn": "শিক্ষার্থীর পরিচিতি",
                "fields": [
                    {
                        "name": "gender",
                        "label_en": "Gender",
                        "label_bn": "লিঙ্গ",
                        "type": "select",
                        "options": [
                            {"value": "Male", "label_en": "Male", "label_bn": "পুরুষ"},
                            {"value": "Female", "label_en": "Female", "label_bn": "নারী"}
                        ]
                    },
                    {
                        "name": "age",
                        "label_en": "Age (Years)",
                        "label_bn": "বয়স (বছর)",
                        "type": "number",
                        "default": 21,
                        "min": 16,
                        "max": 35
                    },
                    {
                        "name": "year_of_study",
                        "label_en": "Year of Study",
                        "label_bn": "অধ্যয়নের বর্ষ",
                        "type": "select",
                        "options": [
                            {"value": "1st year", "label_en": "1st Year", "label_bn": "১ম বর্ষ"},
                            {"value": "2nd year", "label_en": "2nd Year", "label_bn": "২য় বর্ষ"},
                            {"value": "3rd year", "label_en": "3rd Year", "label_bn": "৩য় বর্ষ"},
                            {"value": "4th year", "label_en": "4th Year", "label_bn": "৪র্থ বর্ষ"},
                            {"value": "Masters", "label_en": "Masters", "label_bn": "মাস্টার্স"}
                        ]
                    },
                    {
                        "name": "university_type",
                        "label_en": "University Type",
                        "label_bn": "বিশ্ববিদ্যালয়ের ধরন",
                        "type": "select",
                        "options": [
                            {"value": "Public", "label_en": "Public University", "label_bn": "পাবলিক বিশ্ববিদ্যালয়"},
                            {"value": "Private", "label_en": "Private University", "label_bn": "বেসরকারি বিশ্ববিদ্যালয়"},
                            {"value": "National University college", "label_en": "National University / College", "label_bn": "জাতীয় বিশ্ববিদ্যালয় / কলেজ"}
                        ]
                    },
                    {
                        "name": "where_you_live",
                        "label_en": "Living Arrangement",
                        "label_bn": "বসবাসের স্থান",
                        "type": "select",
                        "options": [
                            {"value": "With family", "label_en": "With Family", "label_bn": "পরিবারের সাথে"},
                            {"value": "Mess-hostel", "label_en": "Mess / Hostel", "label_bn": "মেস / হোস্টেল"},
                            {"value": "Hall", "label_en": "University Hall", "label_bn": "বিশ্ববিদ্যালয় হল"},
                            {"value": "Rented flat", "label_en": "Rented Flat", "label_bn": "ভাড়া বাসা"}
                        ]
                    }
                ]
            },
            {
                "step": 2,
                "title_en": "Income & Baseline Budget",
                "title_bn": "আর্থিক উৎস ও মাসিক বাজেট",
                "fields": [
                    {
                        "name": "total_monthly_money",
                        "label_en": "Total Monthly Money Available",
                        "label_bn": "মাসে মোট প্রাপ্ত অর্থ (টাকা)",
                        "type": "select",
                        "options": [
                            {"value": "<5k", "label_en": "Under 5,000 Tk", "label_bn": "৫,০০০ টাকার কম"},
                            {"value": "5–10k", "label_en": "5,000 – 10,000 Tk", "label_bn": "৫,০০০ – ১০,০০০ টাকা"},
                            {"value": "10–15k", "label_en": "10,000 – 15,000 Tk", "label_bn": "১০,০০০ – ১৫,০০০ টাকা"},
                            {"value": "15–20k", "label_en": "15,000 – 20,000 Tk", "label_bn": "১৫,০০০ – ২০,০০০ টাকা"},
                            {"value": ">20k", "label_en": "Above 20,000 Tk", "label_bn": "২০,০০০ টাকার বেশি"}
                        ]
                    },
                    {
                        "name": "monthly_allowance_fixed",
                        "label_en": "Exact Monthly Allowance (Tk)",
                        "label_bn": "মাসিক সুনির্দিষ্ট বাজেট/টাকা (টাকায়)",
                        "type": "number",
                        "default": 8000,
                        "min": 1000
                    },
                    {
                        "name": "monthly_rent_fixed",
                        "label_en": "Fixed Rent / Accommodation (Tk)",
                        "label_bn": "নির্দিষ্ট মেস বা বাসা ভাড়া (টাকা)",
                        "type": "number",
                        "default": 3000,
                        "min": 0
                    },
                    {
                        "name": "target_savings",
                        "label_en": "Protected Monthly Target Savings (Tk)",
                        "label_bn": "সুরক্ষিত মাসিক সঞ্চয়ের লক্ষ্য (টাকা)",
                        "type": "number",
                        "default": 500,
                        "min": 0
                    },
                    {
                        "name": "savings_goal_fixed",
                        "label_en": "Monthly Savings Target (Tk)",
                        "label_bn": "মাসিক সঞ্চয়ের লক্ষ্য (টাকা)",
                        "type": "number",
                        "default": 1000,
                        "min": 0
                    },
                    {
                        "name": "main_source_of_money",
                        "label_en": "Main Source of Money",
                        "label_bn": "অর্থের প্রধান উৎস",
                        "type": "select",
                        "options": [
                            {"value": "Family", "label_en": "Family", "label_bn": "পরিবার"},
                            {"value": "Tuition-job", "label_en": "Tuition / Part-time Job", "label_bn": "টিউশন / চাকরি"},
                            {"value": "Loan", "label_en": "Loan / Debt", "label_bn": "ঋণ / ধার"},
                            {"value": "Mixed", "label_en": "Mixed Sources", "label_bn": "মিশ্র উৎস"}
                        ]
                    },
                    {
                        "name": "do_you_earn_income",
                        "label_en": "Do You Earn Your Own Income?",
                        "label_bn": "আপনার কি নিজস্ব উপার্জন আছে?",
                        "type": "select",
                        "options": [
                            {"value": "No", "label_en": "No", "label_bn": "না"},
                            {"value": "Yes", "label_en": "Yes", "label_bn": "হ্যাঁ"}
                        ]
                    }
                ]
            },
            {
                "step": 3,
                "title_en": "Financial Habits",
                "title_bn": "আর্থিক অভ্যাস",
                "fields": [
                    {
                        "name": "track_spending",
                        "label_en": "I track my spending regularly (1–5)",
                        "label_bn": "আমি নিয়মিত খরচের হিসাব রাখি (১–৫)",
                        "type": "likert",
                        "min": 1,
                        "max": 5
                    },
                    {
                        "name": "mobile_banking_use",
                        "label_en": "Mobile Banking (bKash/Nagad/Rocket)",
                        "label_bn": "মোবাইল ব্যাংকিং ব্যবহারের ফ্রিকোয়েন্সি",
                        "type": "select",
                        "options": [
                            {"value": "Rarely", "label_en": "Rarely", "label_bn": "খুব কম"},
                            {"value": "Weekly", "label_en": "Weekly", "label_bn": "সাপ্তাহিক"},
                            {"value": "Daily", "label_en": "Daily", "label_bn": "দৈনিক"}
                        ]
                    },
                    {
                        "name": "borrowed_from_friends_baseline",
                        "label_en": "Borrowed from Friends (Last 3 Months)",
                        "label_bn": "গত ৩ মাসে বন্ধুদের থেকে ধার নেওয়ার হার",
                        "type": "select",
                        "options": [
                            {"value": "Never", "label_en": "Never", "label_bn": "কখনও না"},
                            {"value": "1–2", "label_en": "1 to 2 times", "label_bn": "১ – ২ বার"},
                            {"value": "3+", "label_en": "3 or more times", "label_bn": "৩ বার বা তার বেশি"}
                        ]
                    }
                ]
            },
            {
                "step": 4,
                "title_en": "Behavioral Habits (Likert 1–5)",
                "title_bn": "আচরণগত অভ্যাস (স্কেল ১–৫)",
                "fields": [
                    {
                        "name": "aware_balance",
                        "label_en": "I always know roughly how much money I have left.",
                        "label_bn": "আমার কাছে আনুমানিক কত টাকা অবশিষ্ট আছে তা আমি সব সময় জানি।",
                        "type": "likert"
                    },
                    {
                        "name": "aware_weekly_track",
                        "label_en": "I keep track of where most of my money goes each week.",
                        "label_bn": "প্রতি সপ্তাহে আমার সিংহভাগ টাকা কোথায় খরচ হয় তার হিসাব রাখি।",
                        "type": "likert"
                    },
                    {
                        "name": "aware_check_before_buy",
                        "label_en": "I check my balance/expenses before making non-essential purchases.",
                        "label_bn": "অপ্রয়োজনীয় কেনাকাটার আগে আমি আমার ব্যালেন্স বা বাজেট যাচাই করি।",
                        "type": "likert"
                    },
                    {
                        "name": "impulse_spontaneous",
                        "label_en": "I often buy things on the spur of the moment without planning.",
                        "label_bn": "আমি প্রায়ই কোনো পরিকল্পনা ছাড়া ঝোঁকের মাথায় কেনাকাটা করি।",
                        "type": "likert"
                    },
                    {
                        "name": "impulse_discounts",
                        "label_en": "I find it hard to resist discounts, flash sales, or cravings.",
                        "label_bn": "ডিসকাউন্ট, ফ্ল্যাশ সেল বা খাবারের লোভ সামলানো আমার জন্য কঠিন হয়।",
                        "type": "likert"
                    },
                    {
                        "name": "impulse_regret",
                        "label_en": "I frequently regret unplanned purchases shortly after buying them.",
                        "label_bn": "পরিকল্পনাহীন কেনাকাটা করার কিছু পরেই আমি প্রায়ই অনুতপ্ত হই।",
                        "type": "likert"
                    }
                ]
            }
        ]
    }


# --- 2. AUTHENTICATION & SECURITY ENDPOINTS ---
@app.post("/api/auth/register", response_model=AuthResponse)
def register_user(req: UserRegisterRequest):
    try:
        user = db.create_user(req.email, req.password, req.full_name)
        db.get_or_create_referral_code(user['id'], user['full_name'])
        if req.referral_code:
            try:
                db.apply_referral_code(user['id'], req.referral_code)
            except Exception:
                pass
        token = create_user_token(user['id'])
        pro_info = db.check_pro_status(user['id'])
        return AuthResponse(
            status="success",
            user=UserData(
                id=user['id'],
                email=user['email'],
                full_name=user['full_name'],
                is_demo=False,
                is_pro=pro_info['is_pro'],
                has_pin=False,
                avatar_url=user.get('avatar_url'),
                subscription_expiry=pro_info.get('expiry')
            ),
            has_profile=False,
            token=token
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Registration failed: {str(e)}")


@app.post("/api/auth/login", response_model=AuthResponse)
def login_user(req: UserLoginRequest):
    user = db.authenticate_user(req.email, req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    profile = db.get_profile(user['id'])
    token = create_user_token(user['id'])
    pro_info = db.check_pro_status(user['id'])
    has_pin = bool(user.get('pin_code_hash'))
    return AuthResponse(
        status="success",
        user=UserData(
            id=user['id'],
            email=user['email'],
            full_name=user['full_name'],
            calling_name=user.get('calling_name'),
            is_demo=bool(user.get('is_demo', 0)),
            is_pro=pro_info['is_pro'],
            has_pin=has_pin,
            avatar_url=user.get('avatar_url'),
            subscription_expiry=pro_info.get('expiry')
        ),
        has_profile=profile is not None,
        token=token
    )


@app.post("/api/auth/google", response_model=AuthResponse)
def google_sign_in(req: GoogleAuthRequest):
    """Sign In / Sign Up using Google account with avatar and name."""
    user = db.google_auth(req.email, req.full_name, req.avatar_url)
    db.get_or_create_referral_code(user['id'], user['full_name'])
    if req.referral_code:
        try:
            db.apply_referral_code(user['id'], req.referral_code)
        except Exception:
            pass
    profile = db.get_profile(user['id'])
    token = create_user_token(user['id'])
    pro_info = db.check_pro_status(user['id'])
    has_pin = bool(user.get('pin_code_hash'))
    return AuthResponse(
        status="success",
        user=UserData(
            id=user['id'],
            email=user['email'],
            full_name=user['full_name'],
            calling_name=user.get('calling_name'),
            is_demo=bool(user.get('is_demo', 0)),
            is_pro=pro_info['is_pro'],
            has_pin=has_pin,
            avatar_url=user.get('avatar_url'),
            subscription_expiry=pro_info.get('expiry')
        ),
        has_profile=profile is not None,
        token=token
    )


@app.get("/api/user/by-email/{email}", response_model=AuthResponse)
def get_user_by_email(email: str):
    """Restores user profile and authentication context by email (useful on cloud cold starts)."""
    user = db.get_user_by_email(email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    profile = db.get_profile(user["id"])
    token = f"token_{user['id']}"
    pro_info = db.check_pro_status(user['id'])
    has_pin = bool(user.get('pin_code_hash'))
    return AuthResponse(
        status="success",
        user=UserData(
            id=user['id'],
            email=user['email'],
            full_name=user['full_name'],
            calling_name=user.get('calling_name'),
            is_demo=bool(user.get('is_demo', 0)),
            is_pro=pro_info['is_pro'],
            has_pin=has_pin,
            avatar_url=user.get('avatar_url'),
            subscription_expiry=pro_info.get('expiry')
        ),
        has_profile=profile is not None,
        token=token
    )


@app.post("/api/auth/demo", response_model=AuthResponse)
def demo_login():
    """1-Click instant login as pre-seeded demo student."""
    user = db.get_user("demo_student_001")
    if not user:
        db._ensure_demo_user()
        user = db.get_user("demo_student_001")

    profile = db.get_profile("demo_student_001")
    pro_info = db.check_pro_status("demo_student_001")
    return AuthResponse(
        status="success",
        user=UserData(
            id=user['id'],
            email=user['email'],
            full_name=user['full_name'],
            is_demo=True,
            is_pro=pro_info['is_pro'],
            has_pin=bool(user.get('pin_code_hash')),
            avatar_url=user.get('avatar_url'),
            subscription_expiry=pro_info.get('expiry')
        ),
        has_profile=profile is not None,
        token=create_user_token("demo_student_001")
    )


@app.put("/api/user/{user_id}/profile")
def update_student_profile(user_id: str, req: UpdateProfileRequest):
    """Update student name, avatar photo, and academic/housing details in database."""
    res = db.update_user_profile(
        user_id=user_id,
        full_name=req.full_name,
        calling_name=req.calling_name,
        avatar_url=req.avatar_url,
        university_type=req.university_type,
        year_of_study=req.year_of_study,
        where_you_live=req.where_you_live,
        enable_mess_meals=req.enable_mess_meals,
        monthly_allowance_fixed=req.monthly_allowance_fixed,
        monthly_rent_fixed=req.monthly_rent_fixed,
        mess_meal_fixed=req.mess_meal_fixed,
        academic_fee_fixed=req.academic_fee_fixed,
        target_savings=req.target_savings,
        savings_goal_fixed=req.savings_goal_fixed
    )
    if not res.get("user"):
        raise HTTPException(status_code=404, detail="Student user not found.")

    pipeline_service.evaluate_live_student_risk(user_id, trigger_event="profile_updated")
    pro_info = db.check_pro_status(user_id)
    user_data = UserData(
        id=res["user"]['id'],
        email=res["user"]['email'],
        full_name=res["user"]['full_name'],
        is_demo=bool(res["user"].get('is_demo', 0)),
        is_pro=pro_info['is_pro'],
        has_pin=bool(res["user"].get('pin_code_hash')),
        avatar_url=res["user"].get('avatar_url'),
        subscription_expiry=pro_info.get('expiry')
    )
    return {
        "status": "success",
        "user": user_data,
        "profile": res.get("profile")
    }


@app.post("/api/user/{user_id}/avatar", response_model=AvatarUploadResponse)
def upload_student_avatar(user_id: str, req: AvatarUploadRequest):
    """Uploads user avatar to Supabase Cloud Storage ('avatars' bucket) and updates profile."""
    avatar_url = db.upload_avatar_to_storage(user_id, req.image_data)
    return AvatarUploadResponse(avatar_url=avatar_url, status="success")


@app.put("/api/user/{user_id}/target-savings")
def update_student_target_savings(user_id: str, req: UpdateTargetSavingsRequest):
    """Directly sets or updates the protected monthly target savings goal."""
    success = db.update_target_savings(user_id, req.target_savings)
    if not success:
        raise HTTPException(status_code=404, detail="Student profile not found.")

    summary, metrics = pipeline_service.evaluate_live_student_risk(
        user_id,
        trigger_event="target_savings_updated"
    )
    return {
        "status": "success",
        "target_savings": req.target_savings,
        "daily_safe_to_spend": metrics["daily_safe_to_spend"],
        "spendable_variable_pool": metrics["spendable_variable_pool"],
        "updated_risk": summary,
        "dipping_into_savings": metrics["dipping_into_savings"]
    }


@app.put("/api/user/{user_id}/budget-baseline")
def update_student_budget_baseline(user_id: str, req: BudgetBaselineUpdateRequest):
    """
    Dedicated endpoint allowing students to update their baseline money parameters:
    total funds, fixed rent/mess, mess meal advance, academic fee, and target savings anytime.
    Recalibrates the Three-Bucket financial system and live Gradient Boosting ML risk warning.
    """
    profile = db.update_budget_baseline(
        user_id=user_id,
        monthly_allowance_fixed=req.monthly_allowance_fixed,
        monthly_rent_fixed=req.monthly_rent_fixed,
        mess_meal_fixed=req.mess_meal_fixed,
        academic_fee_fixed=req.academic_fee_fixed,
        target_savings=req.target_savings,
        savings_goal_fixed=req.savings_goal_fixed
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Student profile not found.")

    summary, metrics = pipeline_service.evaluate_live_student_risk(
        user_id,
        trigger_event="budget_baseline_updated"
    )
    return {
        "status": "success",
        "profile": ProfileResponse(**profile),
        "daily_safe_to_spend": metrics["daily_safe_to_spend"],
        "spendable_variable_pool": metrics["spendable_variable_pool"],
        "updated_risk": summary
    }


@app.post("/api/auth/set-pin")
def set_app_pin(req: SetPinRequest):
    success = db.set_user_pin(req.user_id, req.pin)
    if not success:
        raise HTTPException(status_code=400, detail="Failed to set App Lock PIN.")
    return {"status": "success", "message": "App Lock PIN updated successfully."}


@app.post("/api/auth/verify-pin")
def verify_app_pin(req: VerifyPinRequest):
    valid = db.verify_user_pin(req.user_id, req.pin)
    if not valid:
        raise HTTPException(status_code=401, detail="Incorrect 4-digit PIN.")
    return {"status": "success", "valid": True}


@app.post("/api/auth/forgot-password")
def forgot_password_reset(req: ForgotPasswordRequest):
    success = db.reset_user_password(req.email, req.new_password)
    if not success:
        raise HTTPException(status_code=404, detail="No student account found with this email.")
    return {"status": "success", "message": "Password reset successfully. You can now log in."}


@app.delete("/api/user/{user_id}")
def delete_student_account(user_id: str, authorization: Optional[str] = Header(None)):
    """Permanently deletes student account and all related records from database."""
    verify_optional_user_ownership(user_id, authorization)
    try:
        success = db.delete_user(user_id)
        if not success:
            raise HTTPException(status_code=404, detail="Student account could not be found.")
        return {"status": "success", "message": "Account and all associated records permanently removed."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Account deletion failed: {str(e)}")


@app.post("/api/user/delete")
def delete_student_account_post(payload: Dict[str, Any]):
    """Alternative POST endpoint for account deletion."""
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required.")
    try:
        success = db.delete_user(user_id)
        return {"status": "success", "message": "Account and all associated records permanently removed."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Account deletion failed: {str(e)}")


# --- 3. PROFILE & ONBOARDING ENDPOINTS ---
@app.post("/api/onboarding", response_model=ProfileResponse)
def save_onboarding_profile(req: BaselineProfileRequest):
    try:
        profile_data = req.model_dump()
        saved = db.save_profile(req.user_id, profile_data)
        pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="onboarding_completed")
        return ProfileResponse(**saved)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save profile: {str(e)}")


@app.get("/api/profile/{user_id}", response_model=ProfileResponse)
def get_student_profile(user_id: str):
    profile = db.get_profile(user_id)
    if not profile and "@" in user_id:
        user = db.get_user_by_email(user_id)
        if user:
            profile = db.get_profile(user["id"])
    if not profile:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    return ProfileResponse(**profile)


# --- 4. MULTI-SOURCE INCOMES & EXPENSES ENDPOINTS ---
@app.post("/api/incomes")
def add_monthly_income(req: IncomeCreateRequest):
    """Adds funds to the student's monthly wallet anytime from Family, Tuition, Freelance, etc."""
    try:
        new_inc = db.add_income(
            user_id=req.user_id,
            amount=req.amount,
            source=req.source,
            payment_method=req.payment_method,
            note=req.note,
            date=req.date
        )
        summary, metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id,
            trigger_event=f"income_added_{req.source.lower()}"
        )
        return {
            "status": "success",
            "income": new_inc,
            "updated_risk": summary,
            "daily_safe_to_spend": metrics["daily_safe_to_spend"],
            "remaining_balance": metrics["remaining_balance"],
            "spendable_variable_pool": metrics["spendable_variable_pool"],
            "total_monthly_money": metrics["monthly_allowance"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add income: {str(e)}")


@app.get("/api/incomes/{user_id}", response_model=List[IncomeItem])
def list_incomes(
    user_id: str,
    month: Optional[str] = Query(None, description="YYYY-MM"),
    limit: int = Query(50, ge=1, le=200)
):
    incomes = db.get_incomes(user_id=user_id, month=month, limit=limit)
    return [IncomeItem(**i) for i in incomes]


@app.delete("/api/incomes/{income_id}")
def delete_income(income_id: str, user_id: str = Query(..., description="User ID owner")):
    success = db.delete_income(income_id, user_id)
    if not success:
        raise HTTPException(status_code=404, detail="Income entry not found or unauthorized.")

    summary, metrics = pipeline_service.evaluate_live_student_risk(
        user_id,
        trigger_event="income_deleted"
    )
    return {
        "status": "success",
        "message": "Income entry deleted",
        "updated_risk": summary,
        "daily_safe_to_spend": metrics["daily_safe_to_spend"],
        "remaining_balance": metrics["remaining_balance"]
    }


@app.post("/api/expenses")
def add_daily_expense(req: ExpenseCreateRequest):
    try:
        new_exp = db.add_expense(
            user_id=req.user_id,
            amount=req.amount,
            category=req.category,
            payment_method=req.payment_method,
            note=req.note,
            date=req.date
        )
        summary, metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id,
            trigger_event=f"expense_added_{req.category.lower()}"
        )
        return {
            "status": "success",
            "expense": new_exp,
            "updated_risk": summary,
            "daily_safe_to_spend": metrics["daily_safe_to_spend"],
            "remaining_balance": metrics["remaining_balance"],
            "spendable_variable_pool": metrics["spendable_variable_pool"],
            "recalibration_note_en": metrics.get("recalibration_note_en"),
            "recalibration_note_bn": metrics.get("recalibration_note_bn"),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add expense: {str(e)}")


@app.get("/api/expenses/{user_id}", response_model=List[ExpenseItem])
def list_expenses(
    user_id: str,
    month: Optional[str] = Query(None, description="YYYY-MM"),
    category: Optional[str] = Query(None, description="Food, Transport, Rent, etc."),
    limit: int = Query(50, ge=1, le=200)
):
    expenses = db.get_expenses(user_id=user_id, month=month, category=category, limit=limit)
    return [ExpenseItem(**e) for e in expenses]


@app.put("/api/expenses/{expense_id}")
def update_daily_expense(expense_id: str, req: Dict[str, Any]):
    user_id = str(req.get("user_id") or "").strip()
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")
    updated = db.update_expense(
        expense_id=expense_id,
        user_id=user_id,
        amount=float(req["amount"]) if req.get("amount") is not None else None,
        category=req.get("category"),
        payment_method=req.get("payment_method"),
        note=req.get("note"),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Expense entry not found or unauthorized.")
    summary, metrics = pipeline_service.evaluate_live_student_risk(user_id, trigger_event="expense_updated")
    return {
        "status": "success",
        "expense": updated,
        "updated_risk": summary,
        "daily_safe_to_spend": metrics["daily_safe_to_spend"],
        "remaining_balance": metrics["remaining_balance"],
        "spendable_variable_pool": metrics["spendable_variable_pool"],
    }


@app.delete("/api/expenses/{expense_id}")
def delete_expense(expense_id: str, user_id: str = Query(..., description="User ID owner")):
    success = db.delete_expense(expense_id, user_id)
    if not success:
        raise HTTPException(status_code=404, detail="Expense not found or unauthorized.")

    summary, metrics = pipeline_service.evaluate_live_student_risk(
        user_id,
        trigger_event="expense_deleted"
    )
    return {
        "status": "success",
        "message": "Expense deleted successfully",
        "updated_risk": summary,
        "daily_safe_to_spend": metrics["daily_safe_to_spend"],
        "remaining_balance": metrics["remaining_balance"]
    }


# --- 5. CALENDAR & DYNAMIC LEDGER (1st to 28th/30th/31st) ---
@app.get("/api/ledger/{user_id}", response_model=CalendarLedgerResponse)
def get_monthly_calendar_ledger(
    user_id: str,
    month: Optional[str] = Query(None, description="YYYY-MM")
):
    """Returns daily net cashflow and chronological unified ledger for the active calendar cycle."""
    ledger = db.get_calendar_ledger(user_id, month)
    return CalendarLedgerResponse(**ledger)


# --- 6. DASHBOARD ENDPOINT ---
@app.get("/api/sync-check/{user_id}")
def check_user_sync_version(user_id: str, v: Optional[str] = Query(None)):
    """Ultra-lightweight endpoint so clients only re-download dashboard/goals/ledger when data changed."""
    current_v = db.get_user_data_version(user_id)
    return {"changed": v != current_v, "v": current_v}


@app.get("/api/dashboard/{user_id}", response_model=DashboardResponse)
def get_user_dashboard(user_id: str):
    try:
        summary, metrics = pipeline_service.evaluate_live_student_risk(
            user_id,
            trigger_event="dashboard_view"
        )
        recent = db.get_expenses(user_id=user_id, limit=8)
        pro_info = db.check_pro_status(user_id)
        query_status = db.get_coach_query_status(user_id)
        active_goal = db.get_active_goal(user_id)
        streak_summary = db.get_streak_summary(user_id, check_in_today=True)
        streak = int(streak_summary.get("current_streak", 0))

        return DashboardResponse(
            user_id=user_id,
            month=metrics["month"],
            monthly_allowance=metrics["monthly_allowance"],
            total_income_added=metrics.get("total_income_added", 0.0),
            total_spent=metrics["total_spent"],
            remaining_balance=metrics["remaining_balance"],
            days_remaining=metrics["days_remaining"],
            daily_safe_to_spend=metrics["daily_safe_to_spend"],
            projected_month_end_savings=metrics["projected_month_end_savings"],
            burn_rate_status=metrics["burn_rate_status"],
            category_breakdown=metrics["category_breakdown"],
            daily_trend=metrics["daily_trend"],
            recent_expenses=[ExpenseItem(**e) for e in recent],
            current_risk=summary,
            is_pro=pro_info["is_pro"],
            pro_tier=pro_info["tier"],
            target_savings=metrics.get("target_savings", 0.0),
            fixed_obligations_spent=metrics.get("fixed_obligations_spent", 0.0),
            fixed_rent=metrics.get("fixed_rent", 0.0),
            mess_meal_fixed=metrics.get("mess_meal_fixed", 0.0),
            academic_fee_fixed=metrics.get("academic_fee_fixed", 0.0),
            enable_mess_meals=metrics.get("enable_mess_meals"),
            variable_spent=metrics.get("variable_spent", 0.0),
            spendable_variable_pool=metrics.get("spendable_variable_pool", 0.0),
            dipping_into_savings=metrics.get("dipping_into_savings", False),
            savings_warning_en=metrics.get("savings_warning_en"),
            savings_warning_bn=metrics.get("savings_warning_bn"),
            recalibration_note_en=metrics.get("recalibration_note_en"),
            recalibration_note_bn=metrics.get("recalibration_note_bn"),
            coach_queries_used=query_status["queries_used"],
            coach_queries_remaining=query_status["queries_remaining"],
            coach_daily_limit=query_status["daily_limit"],
            active_goal=active_goal,
            on_track_streak=streak,
            streak_summary=streak_summary
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load dashboard: {str(e)}")


# --- 7. FREEMIUM + PRO AI SUBSCRIPTION (Tk 50/Month) ---
@app.post("/api/subscription/submit-trx")
def submit_pro_subscription(req: SubscriptionTrxRequest):
    """Submits manual bKash/Nagad Transaction ID for Tk 50/Month Pro AI activation."""
    res = db.submit_subscription_payment(
        user_id=req.user_id,
        payment_method=req.payment_method,
        trx_id=req.trx_id,
        amount=req.amount
    )
    return res


@app.post("/api/subscription/demo-pro-toggle")
def toggle_demo_pro_tier(req: DemoProToggleRequest):
    """Instant 1-click Pro toggle for developer and evaluator testing."""
    db.toggle_demo_pro(req.user_id, req.get_is_enabled())
    pro_info = db.check_pro_status(req.user_id)
    return {
        "status": "success",
        "is_pro": pro_info["is_pro"],
        "tier": pro_info["tier"],
        "message": "Pro status updated successfully."
    }


@app.get("/api/subscription/status/{user_id}", response_model=SubscriptionStatusResponse)
def get_user_subscription_status(user_id: str):
    pro_info = db.check_pro_status(user_id)
    return SubscriptionStatusResponse(
        user_id=user_id,
        is_pro=pro_info["is_pro"],
        tier=pro_info["tier"],
        subscription_expiry=pro_info.get("expiry"),
        expiry=pro_info.get("expiry")
    )


# --- 8. TAKATRACK SMART COACH & PURCHASE SIMULATOR ---
@app.post("/api/ai-coach", response_model=AiCoachResponse)
def get_ai_coach_guidance(req: AiCoachRequest):
    """Generates bilingual guidance via TakaTrack Smart Coach."""
    try:
        pro_info = db.check_pro_status(req.user_id)
        is_pro = pro_info["is_pro"]

        _, metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id,
            trigger_event="coach_consult"
        )
        query_status = db.get_coach_query_status(req.user_id)

        advice = get_daily_coaching(req.user_id, metrics, query_status)
        advice.is_pro = is_pro
        advice.requires_upgrade = not is_pro
        return advice
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Smart Coach error: {str(e)}")


@app.post("/api/coach/ask", response_model=AskCoachResponse)
def ask_smart_coach_question(req: AskCoachRequest):
    """Interactive TakaTrack Smart Coach Q&A with daily fair-use limit (10 queries/day)."""
    try:
        pro_info = db.check_pro_status(req.user_id)
        if not pro_info["is_pro"]:
            raise HTTPException(
                status_code=403,
                detail="TakaTrack Smart Coach Q&A is a Pro feature. Please upgrade for Tk 50/mo."
            )

        query_status = db.get_coach_query_status(req.user_id)
        if query_status["queries_remaining"] <= 0:
            raise HTTPException(
                status_code=429,
                detail="Daily Smart Coach query limit reached (10/10). Resets at midnight."
            )

        updated_status = db.use_coach_query(req.user_id)
        _, metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id,
            trigger_event="coach_question_asked"
        )
        return ask_smart_coach(req.user_id, req.question, metrics, updated_status)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Smart Coach error: {str(e)}")


@app.post("/api/ai-coach/simulate", response_model=PurchaseSimulationResponse)
def simulate_purchase(req: PurchaseSimulationRequest):
    """'Ask AI Before I Buy': Evaluates purchase impact on risk & daily safe allowance before spending."""
    try:
        # Current metrics
        _, curr_metrics = pipeline_service.evaluate_live_student_risk(req.user_id)
        # Simulated metrics
        _, sim_metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id,
            simulated_expense={"category": req.category, "amount": req.amount}
        )

        active_goal = db.get_active_goal(req.user_id)

        simulation = simulate_purchase_advice(
            current_metrics=curr_metrics,
            simulated_metrics=sim_metrics,
            item_title=req.item_title,
            amount=req.amount,
            category=req.category,
            goal_info=active_goal
        )
        return simulation
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulation error: {str(e)}")


# --- 8.5 SAVINGS GOALS (DREAM GOAL VAULT & TIMELINE) ---
@app.get("/api/goals/{user_id}", response_model=List[SavingsGoalModel])
def get_user_goals(user_id: str):
    """Fetches all savings goals for the user, with dynamically computed progress and timeline."""
    goals = db.get_user_goals(user_id)
    return [SavingsGoalModel(**g) for g in goals]


@app.post("/api/goals", response_model=SavingsGoalModel)
def create_goal(req: CreateGoalRequest):
    """Creates a new Dream Goal with monthly ring-fencing commitment."""
    try:
        goal = db.create_savings_goal(
            user_id=req.user_id,
            title=req.title,
            target_amount=req.target_amount,
            monthly_commitment=req.monthly_commitment,
            initial_saved=req.initial_saved,
            category=req.category,
            planning_mode=req.planning_mode,
            target_months=req.target_months or 6,
            target_date=req.target_date
        )
        pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="goal_created")
        return SavingsGoalModel(**goal)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Create goal error: {str(e)}")


@app.put("/api/goals/{goal_id}/boost", response_model=SavingsGoalModel)
def boost_goal(goal_id: str, req: BoostGoalRequest):
    """Instant Boost: Deposits extra cash into Goal Vault anytime, accelerating completion date."""
    try:
        goal = db.boost_savings_goal(goal_id, req.user_id, req.amount)
        if not goal:
            raise HTTPException(status_code=404, detail="Savings goal not found")
        pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="goal_boosted")
        return SavingsGoalModel(**goal)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Boost goal error: {str(e)}")


@app.put("/api/goals/{goal_id}/toggle-pause", response_model=SavingsGoalModel)
def toggle_goal_pause(goal_id: str, req: ToggleGoalPauseRequest):
    """Toggles Pause/Skip for this month with empathetic dynamic timeline adjustment."""
    try:
        goal = db.toggle_goal_pause(goal_id, req.user_id)
        if not goal:
            raise HTTPException(status_code=404, detail="Savings goal not found")
        pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="goal_pause_toggled")
        return SavingsGoalModel(**goal)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Toggle pause error: {str(e)}")


@app.post("/api/goals/{goal_id}/sweep", response_model=SavingsGoalModel)
def sweep_leftover(goal_id: str, req: SweepLeftoverRequest):
    """1-Tap Month-End Sweep: Sweeps unspent variable pocket money into the active goal vault."""
    try:
        goal = db.sweep_leftover_to_goal(goal_id, req.user_id, req.amount)
        if not goal:
            raise HTTPException(status_code=404, detail="Goal or user not found")
        pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="goal_swept")
        return SavingsGoalModel(**goal)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Sweep leftover error: {str(e)}")


@app.delete("/api/goals/{goal_id}")
def delete_goal(goal_id: str, user_id: str = Query(..., description="User ID owner")):
    """Permanently deletes a savings goal and recalibrates protected target savings & live risk."""
    try:
        success = db.delete_savings_goal(goal_id, user_id)
        if not success:
            raise HTTPException(status_code=404, detail="Savings goal not found or unauthorized.")
        summary, metrics = pipeline_service.evaluate_live_student_risk(
            user_id,
            trigger_event="goal_deleted"
        )
        return {
            "status": "success",
            "message": "Savings goal deleted successfully",
            "updated_risk": summary,
            "daily_safe_to_spend": metrics["daily_safe_to_spend"],
            "remaining_balance": metrics["remaining_balance"]
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete goal error: {str(e)}")


@app.get("/api/streak/leaderboard")
def get_streak_leaderboard_endpoint(user_id: Optional[str] = Query(None)):
    """Returns Top 10 Streak Leaderboard, requesting user's rank, active streak offers, and user's applications."""
    try:
        lb = db.get_streak_leaderboard(user_id=user_id, limit=10)
        offers = db.get_streak_offers(include_inactive=False)
        apps = db.get_user_offer_applications(user_id) if user_id else []
        return {**lb, "offers": offers, "applications": apps}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Leaderboard error: {str(e)}")


@app.post("/api/streak/{user_id}/apply-offer")
def apply_streak_offer_endpoint(user_id: str, offer_id: str = Query("offer_30d_smart_coach")):
    """Allows eligible users (e.g. 30+ continuous streak days) to apply for the Smart Coach Pro offer."""
    try:
        app_record = db.apply_for_streak_offer(user_id, offer_id)
        return {"status": "success", "application": app_record}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Offer application error: {str(e)}")


@app.get("/api/streak/{user_id}")
def get_user_streak(user_id: str):
    """Returns continuous streak, 7-day calendar status, 80% monthly target, and First-100 30-day challenge status."""
    try:
        summary = db.get_streak_summary(user_id, check_in_today=True)
        summary["on_track_streak"] = summary.get("current_streak", 0)
        return summary
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Streak error: {str(e)}")


@app.post("/api/streak/{user_id}/checkin")
def checkin_user_streak(user_id: str):
    """Explicit daily check-in endpoint updating continuous streak and First-100 milestone."""
    try:
        summary = db.get_streak_summary(user_id, check_in_today=True)
        summary["on_track_streak"] = summary.get("current_streak", 0)
        return summary
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Streak check-in error: {str(e)}")


# --- 8.6 CAMPUS PEER DEBT & LENDING (দেনা-পাওনা / ধারের খাতা) ---
@app.post("/api/debts", response_model=PeerDebtItem)
def create_peer_debt_endpoint(req: PeerDebtCreateRequest):
    """Logs money borrowed from or lent to friends (আমি পাবো / আমি দেবো)."""
    try:
        debt = db.add_peer_debt(
            user_id=req.user_id,
            debt_type=req.type,
            person_name=req.person_name,
            amount=req.amount,
            note=req.note,
            due_date=req.due_date
        )
        return PeerDebtItem(**debt)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to record debt: {str(e)}")


@app.get("/api/debts/{user_id}", response_model=PeerDebtSummaryResponse)
def get_peer_debts_endpoint(user_id: str, status: Optional[str] = Query("all")):
    """Returns all campus peer debts, total owed to me, total I owe, and net balance."""
    try:
        res = db.get_peer_debts(user_id, status=status or "all")
        return PeerDebtSummaryResponse(
            status="success",
            debts=[PeerDebtItem(**d) for d in res["debts"]],
            total_owed_to_me=res["total_owed_to_me"],
            total_i_owe=res["total_i_owe"],
            net_peer_balance=res["net_peer_balance"]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch peer debts: {str(e)}")


@app.put("/api/debts/{debt_id}/settle")
def settle_peer_debt_endpoint(debt_id: str, user_id: str = Query(...)):
    """1-Tap Settle: Marks debt as repaid and automatically replenishes/updates student daily budget."""
    try:
        res = db.settle_peer_debt(debt_id, user_id, create_transaction=True)
        if not res:
            raise HTTPException(status_code=404, detail="Debt record not found")
        # Recalibrate live ML risk and daily safe limit
        summary, metrics = pipeline_service.evaluate_live_student_risk(
            user_id,
            trigger_event="peer_debt_settled"
        )
        return {
            "status": "success",
            "message": "Peer debt settled successfully",
            "daily_safe_to_spend": metrics["daily_safe_to_spend"],
            "remaining_balance": metrics["remaining_balance"],
            "updated_risk": summary
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to settle debt: {str(e)}")


@app.delete("/api/debts/{debt_id}")
def delete_peer_debt_endpoint(debt_id: str, user_id: str = Query(...)):
    """Deletes a peer debt entry."""
    success = db.delete_peer_debt(debt_id, user_id)
    if not success:
        raise HTTPException(status_code=404, detail="Debt record not found")
    return {"status": "success", "message": "Debt entry deleted"}


# --- 8.7 PERSONAL MESS MEAL & DEPOSIT ASSISTANT (আমার মেস মিল ও হিসাব) ---
@app.post("/api/mess/meal")
def log_mess_meal_endpoint(req: MessMealLogRequest):
    """1-Tap Daily Meal Logger: Records meals eaten (0, 0.5, 1.0, 1.5, 2.0)."""
    try:
        res = db.log_mess_meal(
            user_id=req.user_id,
            date=req.date,
            meal_count=req.meal_count,
            note=req.note
        )
        return res
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to log mess meal: {str(e)}")


@app.get("/api/mess/{user_id}", response_model=MessSummaryResponse)
def get_mess_summary_endpoint(user_id: str, month: Optional[str] = Query(None)):
    """Returns monthly meal consumption, estimated food cost, advance deposit balance, and refund surplus."""
    try:
        res = db.get_mess_summary(user_id, month=month)
        return MessSummaryResponse(**res)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get mess summary: {str(e)}")


@app.put("/api/mess/rate")
def update_mess_rate_endpoint(req: MessMealRateUpdateRequest):
    """Updates estimated meal rate (e.g. ৳50/meal) for live food cost calculation."""
    try:
        success = db.update_estimated_meal_rate(req.user_id, req.estimated_meal_rate)
        if not success:
            raise HTTPException(status_code=404, detail="Student profile not found")
        return {"status": "success", "estimated_meal_rate": req.estimated_meal_rate}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update meal rate: {str(e)}")


@app.put("/api/mess/total-meals", response_model=MessSummaryResponse)
def update_mess_total_meals_endpoint(req: MessTotalMealsUpdateRequest):
    """Directly sets or updates the month's Total Meals (e.g. when starting mid-month)."""
    try:
        summary = db.update_mess_total_meals(req.user_id, req.total_meals, month=req.month)
        return MessSummaryResponse(**summary)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update total meals: {str(e)}")


@app.put("/api/mess/advance")
def update_mess_advance_endpoint(req: MessAdvanceUpdateRequest):
    """Updates monthly mess meal advance deposit paid."""
    try:
        success = db.update_mess_advance(req.user_id, req.meal_advance_paid)
        if not success:
            raise HTTPException(status_code=404, detail="Student profile not found")
        return {"status": "success", "meal_advance_paid": req.meal_advance_paid}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update mess advance: {str(e)}")


@app.put("/api/mess/toggle")
def toggle_mess_meal_endpoint(req: MessToggleRequest):
    """Toggles the mess meal system ON or OFF (e.g. for rented flat or mess/hostel)."""
    try:
        success = db.toggle_mess_meal_system(req.user_id, req.enable_mess_meals)
        summary, metrics = pipeline_service.evaluate_live_student_risk(req.user_id, trigger_event="mess_toggle")
        return {
            "status": "success",
            "enable_mess_meals": req.enable_mess_meals,
            "dashboard": metrics
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to toggle mess meal system: {str(e)}")


# --- 9. MONTHLY ARCHIVES & STATEMENTS ---
@app.get("/api/report/monthly/{user_id}", response_model=MonthlyReportResponse)
def get_monthly_financial_report(user_id: str, month: Optional[str] = Query(None, description="Month in YYYY-MM format")):
    """
    Generates comprehensive student monthly financial statement.
    Calculates total funds, ring-fenced fixed obligations (rent, mess meals, tuition),
    protected target savings, variable category spend, full ledger, and ML risk evaluation.
    """
    try:
        report = db.generate_monthly_report(user_id, month)
        return MonthlyReportResponse(**report)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate monthly statement: {str(e)}")


@app.get("/api/archives/{user_id}", response_model=List[MonthlyArchiveItem])
def get_user_monthly_archives(user_id: str):
    archives = db.get_monthly_archives(user_id)
    return [MonthlyArchiveItem(**a) for a in archives]


@app.post("/api/archives/run-month-end")
def run_month_end_archive(user_id: str, month: str = Query(..., description="YYYY-MM")):
    """Archives the completed calendar month and records historical totals."""
    summary, metrics = pipeline_service.evaluate_live_student_risk(user_id)
    archive_id = db.archive_month(
        user_id=user_id,
        month=month,
        total_income=metrics["monthly_allowance"],
        total_spent=metrics["total_spent"],
        ending_balance=metrics["remaining_balance"],
        final_risk_score=summary.risk_score_pct,
        summary_data=metrics
    )
    return {
        "status": "success",
        "archive_id": archive_id,
        "message": f"Month {month} archived successfully."
    }


@app.get("/api/month/rollover-status/{user_id}", response_model=MonthRolloverStatusResponse)
def get_month_rollover_status_endpoint(user_id: str):
    """Checks if the user has entered a new calendar month with prior-month activity."""
    try:
        data = db.get_month_rollover_status(user_id)
        return MonthRolloverStatusResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to check month rollover status: {str(e)}")


@app.post("/api/month/apply-rollover")
def apply_month_rollover_endpoint(req: MonthRolloverApplyRequest, authorization: Optional[str] = Header(None)):
    """Applies or dismisses new-month carryover and optionally updates baseline obligations."""
    verify_optional_user_ownership(req.user_id, authorization)
    try:
        now = db._dhaka_now()
        current_month = now.strftime("%Y-%m")
        today_str = now.strftime("%Y-%m-%d")

        if (
            req.monthly_allowance_fixed is not None
            or req.monthly_rent_fixed is not None
            or req.mess_meal_fixed is not None
        ):
            db.update_budget_baseline(
                user_id=req.user_id,
                monthly_allowance_fixed=req.monthly_allowance_fixed,
                monthly_rent_fixed=req.monthly_rent_fixed,
                mess_meal_fixed=req.mess_meal_fixed,
            )

        if req.action == "carry_over" and req.carry_over_amount > 0:
            db.add_income(
                user_id=req.user_id,
                amount=req.carry_over_amount,
                source="Other",
                note="Previous month unspent carryover",
                date=today_str,
            )

        db.mark_month_rollover_done(
            user_id=req.user_id,
            month=current_month,
            action=req.action,
            carry_over_amount=req.carry_over_amount if req.action == "carry_over" else 0.0,
        )

        summary, metrics = pipeline_service.evaluate_live_student_risk(
            req.user_id, trigger_event="month_rollover"
        )
        return {
            "status": "success",
            "current_risk": summary.model_dump() if hasattr(summary, "model_dump") else summary,
            "dashboard": metrics,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to apply month rollover: {str(e)}")


# --- 10. RETRAINING CHECK-IN & EXPORT ---
@app.post("/api/month-end-checkin", response_model=MonthEndCheckinResponse)
def submit_month_end_checkin(req: MonthEndCheckinRequest):
    try:
        summary, metrics = pipeline_service.evaluate_live_student_risk(req.user_id)
        survey_row = dict(metrics.get("survey_row", {}))
        survey_row["Do you often run out of money before the end of the month?"] = "Yes" if req.actual_ran_out_of_money else "No"

        checkin_id = db.record_month_end_checkin(
            user_id=req.user_id,
            month=req.month,
            actual_ran_out_of_money=req.actual_ran_out_of_money,
            final_risk_score_predicted=summary.risk_score_pct,
            final_spent_total=metrics["total_spent"],
            feedback_notes=req.feedback_notes,
            survey_row=survey_row
        )

        all_checkins = db.get_all_checkins_for_retraining()
        return MonthEndCheckinResponse(
            status="success",
            checkin_id=checkin_id,
            message="Month-end check-in recorded successfully for model retraining.",
            total_retraining_records=len(all_checkins)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Check-in error: {str(e)}")


@app.get("/api/month-end-checkin/export")
def export_retraining_dataset(format: str = Query("json")):
    rows = db.get_all_checkins_for_retraining()
    if format == "csv":
        df = pd.DataFrame(rows)
        stream = io.StringIO()
        df.to_csv(stream, index=False)
        return Response(
            content=stream.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=retraining_dataset.csv"}
        )
    return {"total_records": len(rows), "records": rows}


# --- 11. BACKWARD COMPATIBILITY ENDPOINTS ---
@app.post("/predict-risk", response_model=RiskPredictionResponse)
def predict_financial_risk(student: StudentInput):
    try:
        risk_score_pct, tier, tier_bn, warning_en, warning_bn, composite, drivers = (
            pipeline_service.predict_risk(student)
        )

        advice = generate_gemini_advice(
            risk_score=risk_score_pct,
            tier=tier,
            drivers=drivers,
            student_data=student,
            composite=composite
        )

        prediction_id = str(uuid.uuid4())

        return RiskPredictionResponse(
            risk_score_pct=risk_score_pct,
            risk_tier=tier,
            risk_tier_bn=tier_bn,
            summary_warning_en=warning_en,
            summary_warning_bn=warning_bn,
            composite_scores=composite,
            top_drivers=drivers,
            advice=advice,
            prediction_id=prediction_id
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction error: {str(e)}")


@app.post("/api/app-feedback")
def submit_app_feedback_endpoint(req: Dict[str, Any]):
    user_id = str(req.get("user_id") or "").strip()
    message = str(req.get("message") or "").strip()
    if not user_id or not message:
        raise HTTPException(status_code=400, detail="user_id and message are required")
    category = str(req.get("category") or "General")
    rating = int(req.get("rating") or 5)
    entry = db.submit_app_feedback(user_id=user_id, category=category, rating=rating, message=message)
    return {"status": "success", "feedback": entry}


@app.get("/api/announcements")
def get_public_announcements():
    """Returns active admin announcements & active streak offers for the mobile app."""
    items = db.admin_get_announcements()
    active = [a for a in items if a.get("is_active", True)]
    active_offers = db.get_streak_offers(include_inactive=False)
    for o in active_offers:
        active.append({
            "id": f"offer_notice_{o.get('id')}",
            "title": o.get("title") or "Streak Offer",
            "message": o.get("description") or f"Reach {o.get('min_streak', 30)}-day streak for {o.get('reward_days', 30)} days Pro!",
            "is_active": True,
            "created_at": o.get("created_at") or "",
        })
    return {"status": "success", "announcements": active}


@app.post("/feedback", response_model=FeedbackResponse)
def submit_feedback(feedback: FeedbackRequest):
    try:
        inputs_dict = feedback.student_inputs.model_dump() if feedback.student_inputs else None
        record_id = feedback_store.record_feedback(
            prediction_id=feedback.prediction_id,
            actual_ran_out_of_money=feedback.actual_ran_out_of_money,
            feedback_notes=feedback.feedback_notes,
            student_inputs=inputs_dict
        )
        total = feedback_store.get_count()
        return FeedbackResponse(
            status="success",
            message=f"Feedback recorded successfully (Record ID: {record_id})",
            total_feedback_records=total
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Feedback recording error: {str(e)}")


_PRIVACY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pockit (Pocket Kit) — Privacy Policy</title>
  <link rel="icon" type="image/png" href="https://pockit-backend-eppq.onrender.com/favicon.png" />
  <link rel="canonical" href="https://pockit-backend-eppq.onrender.com/privacy" />
  <meta name="description" content="Privacy policy and self-service data deletion guide for Pockit (Pocket Kit) — Student Financial Management App." />
  <meta name="robots" content="index, follow" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #F8FAFC; color: #0F172A; margin: 0; padding: 32px 16px; line-height: 1.65; }
    .card { max-width: 760px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05); }
    h1 { margin-top: 0; font-size: 26px; color: #0F172A; }
    h2 { font-size: 17px; margin-top: 24px; color: #1E293B; }
    .badge { display: inline-block; background: #FFF7ED; color: #EA580C; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
    p, li { color: #334155; font-size: 14.5px; }
    .muted { color: #64748B; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Pockit — Student Financial Intelligence</span>
    <h1>Privacy Policy</h1>
    <p class="muted">Effective Date: November 26, 2026</p>
    <p>Pockit ("we", "our", or "the App") respects your privacy and is committed to protecting your personal and financial data. This Privacy Policy explains what information we collect, how we use it, and your rights regarding your data.</p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account Information:</strong> Name, email address, and optional profile photo when you register with email/password or sign in with Google.</li>
      <li><strong>Financial &amp; Budget Inputs:</strong> Monthly allowance, fixed rent, mess meal advances, daily meal counts, expenses, incomes, savings goals, and financial habit survey responses that you enter.</li>
      <li><strong>App Usage &amp; Feedback:</strong> Daily streak check-ins, optional in-app feedback, bug reports, and month-end check-ins used to improve our financial risk forecasting model.</li>
    </ul>

    <h2>2. How We Use Your Information</h2>
    <ul>
      <li>To calculate your Safe Daily Spending Limit, Mess Meal Refund balance, Dream Goal progress, and financial risk score.</li>
      <li>To sync your data securely across devices and provide Smart Coach insights.</li>
      <li>We <strong>never sell</strong> your personal data or share it with third-party advertisers.</li>
    </ul>

    <h2>3. Data Storage &amp; Security</h2>
    <p>All data is transmitted over encrypted HTTPS/TLS connections and stored securely using Supabase Cloud authentication and PostgreSQL databases. Optional 4-digit PIN lock hashes are stored securely and never exposed in plain text.</p>

    <h2>4. Account &amp; Data Deletion</h2>
    <p>You can permanently delete your account and all associated financial records at any time directly inside the app via <strong>Profile &rarr; Delete Account Permanently</strong>. You may also request deletion by emailing <a href="mailto:miftahurr503@gmail.com">miftahurr503@gmail.com</a>.</p>

    <h2>5. Contact Us</h2>
    <p>If you have questions about this Privacy Policy, contact us at <a href="mailto:miftahurr503@gmail.com">miftahurr503@gmail.com</a>.</p>
  </div>
</body>
</html>"""


@app.get("/privacy", response_class=HTMLResponse)
def privacy_policy_page():
    return HTMLResponse(content=_PRIVACY_HTML)


@app.get("/delete-account", response_class=HTMLResponse)
def delete_account_info_page():
    return HTMLResponse(content=_PRIVACY_HTML)


_LANDING_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pockit Student Expense Tracker (Pocket Kit App) — Pockit by Swapnil | Mess Meal &amp; Budget BD</title>
  <link rel="icon" type="image/png" href="https://pockit-backend-eppq.onrender.com/favicon.png" />
  <meta name="description" content="Pockit Student Expense Tracker (Pocket Kit apps) by Swapnil — free bilingual (English &amp; বাংলা) khoroch track app, mess meal hisab calculator, bKash/Nagad SMS tracker, and ML risk coach for Bangladesh." />
  <meta name="keywords" content="Pockit, Pockit Swapnil, Pockit by Swapnil, Pocket Kit, Pocket Kit app, Pocket Kit apps, Pockit student expense tracker, Pockit APK download, student expense tracker Bangladesh, budget app BD, mess meal calculator, bKash Nagad tracker, khoroch track app, taka hisab app, mess meal hisab, ছাত্রদের বাজেট অ্যাপ, খরচ ট্র্যাকার, টাকা হিসাব অ্যাপ, মেস মিল হিসাব" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="https://pockit-backend-eppq.onrender.com/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Pockit (Pocket Kit)" />
  <meta property="og:title" content="Pockit (Pocket Kit) — Student Money, Khoroch Track &amp; Mess Meal Coach" />
  <meta property="og:description" content="Free Android APK! Track daily khoroch (খরচ), mess meals, bKash/Nagad inflows, and savings goals with ML risk coaching." />
  <meta property="og:url" content="https://pockit-backend-eppq.onrender.com/" />
  <meta property="og:image" content="https://pockit-backend-eppq.onrender.com/og-image.png" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Pockit (Pocket Kit) — Student Financial Management &amp; ML Risk Coach" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Pockit (Pocket Kit) — Student Money &amp; Khoroch Track App" />
  <meta name="twitter:description" content="Free bilingual (EN/BN) student expense tracker, mess meal calculator &amp; ML financial risk coach for Bangladesh." />
  <meta name="twitter:image" content="https://pockit-backend-eppq.onrender.com/og-image.png" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Pockit Student Expense Tracker (Pocket Kit) — Pockit by Swapnil",
    "alternateName": ["Pockit App", "Pockit Swapnil", "Pocket Kit", "Pocket Kit app", "Pocket Kit apps", "Pockit student expense tracker", "Khoroch Track BD"],
    "softwareVersion": "2.1.2",
    "operatingSystem": "Android, Web",
    "applicationCategory": "FinanceApplication",
    "inLanguage": ["en", "bn"],
    "image": "https://pockit-backend-eppq.onrender.com/og-image.png",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "BDT"
    },
    "downloadUrl": "https://pockit-backend-eppq.onrender.com/download",
    "installUrl": "https://github.com/Swapnil-360/pockit-student-finance/releases/latest",
    "author": {
      "@type": "Person",
      "name": "Md. Miftahur Rahman Swapnil",
      "url": "https://mrswapnil.me"
    },
    "description": "Free bilingual (English & Bangla) student financial management, daily khoroch tracker, mess meal refund calculator, and ML risk coach for Bangladesh."
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "How do I download Pockit Android APK for free?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Click the Download Android APK button on this page or visit the official GitHub Releases page (github.com/Swapnil-360/pockit-student-finance/releases/latest) to download the latest APK for free."
        }
      },
      {
        "@type": "Question",
        "name": "Does Pockit support Bangla, mess meal calculation, and bKash/Nagad tracking?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Pockit is 100% bilingual (English & বাংলা) and includes a Mess Meal & Refund Tracker, bKash/Nagad/Rocket cashflow logging, Dream Goal Vault, and Gemini AI financial coaching."
        }
      },
      {
        "@type": "Question",
        "name": "Who is Pockit BD (Pocket Kit) built for?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Pockit BD is built for Bangladeshi university students living in university halls, bachelor mess-hostels, rented flats, or with family, helping track monthly funds, tuition/freelance inflows, daily khoroch, and month-end budget risk without an account required in Guest Mode."
        }
      }
    ]
  }
  </script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1218; color: #F8FAFC; margin: 0; padding: 36px 16px; line-height: 1.65; }
    .wrap { max-width: 860px; margin: 0 auto; }
    .card { background: #121A22; border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 32px; }
    .badge { display: inline-block; background: rgba(244,123,78,0.16); color: #F47B4E; font-weight: 700; font-size: 12px; padding: 5px 12px; border-radius: 999px; }
    h1 { font-size: 29px; margin: 14px 0 10px; line-height: 1.24; }
    .sub { color: #94A3B8; font-size: 15.5px; margin-bottom: 22px; }
    .cta-row { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 26px; }
    .btn { display: inline-block; padding: 12px 22px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 14px; }
    .btn-primary { background: #10B981; color: #052E16; }
    .btn-secondary { background: rgba(255,255,255,0.06); color: #F8FAFC; border: 1px solid rgba(255,255,255,0.12); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 26px; }
    .feat { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 14px; padding: 16px; }
    .feat h2 { font-size: 15px; margin: 0 0 6px; color: #F47B4E; }
    .feat p { font-size: 13.5px; color: #CBD5E1; margin: 0; }
    .faq-box { border-top: 1px solid rgba(255,255,255,0.08); padding-top: 22px; }
    .faq-box h2.sec { font-size: 17px; color: #F8FAFC; margin: 0 0 14px; }
    .faq-item { background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 14px 16px; margin-bottom: 10px; }
    .faq-item h3 { font-size: 14px; margin: 0 0 4px; color: #34D399; }
    .faq-item p { font-size: 13.2px; color: #CBD5E1; margin: 0; }
    footer { margin-top: 24px; font-size: 12.5px; color: #64748B; text-align: center; }
    footer a { color: #94A3B8; }
  </style>
</head>
<body>
  <main class="wrap">
    <section class="card">
      <span class="badge">Pockit Swapnil · Pocket Kit App · v2.1.2 Free Android APK</span>
      <h1>Pockit Student Expense Tracker (Pocket Kit App) — Mess Meal Hisab &amp; Risk Coach</h1>
      <p class="sub">Welcome to <strong>Pockit (Pocket Kit)</strong> by <strong>Swapnil</strong>—a free bilingual (English &amp; বাংলা) <strong>Pockit student expense tracker</strong> and daily budget app for Bangladesh (ছাত্রদের বাজেট অ্যাপ). Part of the <strong>Pocket Kit apps</strong> ecosystem for tracking daily khoroch (খরচের হিসাব / টাকা হিসাব), hall or bachelor <strong>mess meal hisab</strong> (মেস মিল হিসাব &amp; refunds), bKash/Nagad SMS inflows, and month-end ML financial risk.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/download">Direct Download APK (v2.1.2 Free)</a>
        <a class="btn btn-secondary" href="https://github.com/Swapnil-360/pockit-student-finance/releases/latest">All GitHub Releases</a>
        <a class="btn btn-secondary" href="https://github.com/Swapnil-360/pockit-student-finance">Source on GitHub</a>
      </div>
      <div class="grid">
        <div class="feat">
          <h2>Safe Daily Spending Limit</h2>
          <p>Ring-fences fixed seat rent, tuition reserve, and protected target savings so you know your exact daily khoroch allowance.</p>
        </div>
        <div class="feat">
          <h2>Mess Meal Hisab &amp; Refunds</h2>
          <p>Built for Bangladeshi mess-hostels &amp; halls: log daily meals, track advance balances, and calculate automatic month-end refunds.</p>
        </div>
        <div class="feat">
          <h2>ML Risk &amp; What-If Simulator</h2>
          <p>24-feature ML risk forecasting with personalized counterfactual cuts, interactive daily cut sliders, and Smart Coach advice.</p>
        </div>
        <div class="feat">
          <h2>bKash / Nagad SMS &amp; 1-Tap Log</h2>
          <p>Auto-detect inflows/outflows from MFS SMS, log Tea/Rickshaw/Meal in 1 tap with 6s Undo, and share campus referral links.</p>
        </div>
      </div>
      <div class="faq-box">
        <h2 class="sec">Frequently Asked Questions — Student Money &amp; Mess Meal App BD</h2>
        <div class="faq-item">
          <h3>How do I download Pockit Android APK for free?</h3>
          <p>Click the Direct Download APK button on this page or visit <a href="/download" style="color:#34D399;">/download</a> (and our official GitHub Releases page) to install Pockit v2.1.2 free—no Play Store required.</p>
        </div>
        <div class="faq-item">
          <h3>Does Pockit support Bangla, mess meal calculation, and bKash/Nagad tracking?</h3>
          <p>Yes. Pockit (Pocket Kit) is 100% bilingual (English &amp; বাংলা) with Mess Meal &amp; Refund Tracking (মেস মিল হিসাব), bKash/Nagad/Rocket SMS parsing, Dream Goal Vault, and Smart Coach tips.</p>
        </div>
        <div class="faq-item">
          <h3>Who is Pockit BD (Pocket Kit) built for?</h3>
          <p>Built specifically for university students in Bangladesh (Dhaka, Chattogram, Rajshahi, and nationwide) across university halls, bachelor messes, rented flats, and day-scholar family homes—try everything instantly in Guest Mode without registration.</p>
        </div>
      </div>
    </section>
    <footer>
      <strong>Pockit Swapnil</strong> (Pocket Kit Apps) · Built by <a href="https://mrswapnil.me">Md. Miftahur Rahman Swapnil</a> ·
      <a href="/privacy">Privacy Policy</a> ·
      <a href="mailto:miftahurr503@gmail.com">miftahurr503@gmail.com</a>
    </footer>
  </main>
</body>
</html>"""


@app.get("/api/user/{user_id}/referral")
def get_user_referral(user_id: str):
    return db.get_user_referral_summary(user_id)


@app.post("/api/user/{user_id}/apply-referral")
def apply_user_referral(user_id: str, req: ApplyReferralRequest):
    try:
        res = db.apply_referral_code(user_id, req.referral_code)
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@app.get("/download", response_class=HTMLResponse)
def download_app_page(ref: Optional[str] = Query(None)):
    clean_ref = "".join(ch for ch in (ref or "").strip().upper() if ch.isalnum() or ch == "-")
    referrer = db.lookup_referrer_by_code(clean_ref) if clean_ref else None
    ref_name = (referrer or {}).get("full_name") or (referrer or {}).get("calling_name") or ""
    invite_banner = ""
    og_title = "Download Pockit Student Expense Tracker v2.1.2 (Pocket Kit App by Swapnil)"
    og_desc = "Download Pockit Swapnil / Pocket Kit apps Android APK free! Bilingual EN/বাংলা student expense tracker, mess meal calculator, bKash/Nagad SMS parser &amp; ML risk coach."
    canonical_url = "https://pockit-backend-eppq.onrender.com/download"
    if clean_ref:
        who = html_lib.escape(ref_name if ref_name else f"Friend ({clean_ref})")
        safe_code = html_lib.escape(clean_ref)
        og_title = f"Invited by {who} — Download Pockit (Pocket Kit App) v2.1.2"
        og_desc = f"Use referral code {safe_code} after installing Pockit to unlock campus rewards &amp; smart student budgeting!"
        invite_banner = (
            f'<div class="ref-box">'
            f'<strong>Invited by {who}</strong>'
            f'<span>Use referral code <code>{safe_code}</code> after installing Pockit to unlock campus referral rewards!</span>'
            f'</div>'
        )
    html = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>__PAGE_TITLE__</title>
  <link rel="icon" type="image/png" href="https://pockit-backend-eppq.onrender.com/favicon.png" />
  <meta name="description" content="__OG_DESC__" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="__CANONICAL_URL__" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Pockit (Pocket Kit)" />
  <meta property="og:title" content="__OG_TITLE__" />
  <meta property="og:description" content="__OG_DESC__" />
  <meta property="og:url" content="__CANONICAL_URL__" />
  <meta property="og:image" content="https://pockit-backend-eppq.onrender.com/og-image.png" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Pockit (Pocket Kit) — Free Android APK for Bangladeshi University Students" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="__OG_TITLE__" />
  <meta name="twitter:description" content="__OG_DESC__" />
  <meta name="twitter:image" content="https://pockit-backend-eppq.onrender.com/og-image.png" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1218; color: #F8FAFC; margin: 0; padding: 32px 16px; line-height: 1.6; }
    .wrap { max-width: 560px; margin: 0 auto; }
    .card { background: #121A22; border: 1px solid rgba(255,255,255,0.08); border-radius: 22px; padding: 28px; }
    .pill { display: inline-block; background: rgba(16,185,129,0.16); color: #34D399; font-weight: 700; font-size: 12px; padding: 4px 12px; border-radius: 999px; }
    h1 { font-size: 26px; margin: 12px 0 6px; }
    .sub { color: #94A3B8; font-size: 14px; margin-bottom: 18px; }
    .ref-box { background: rgba(244,123,78,0.12); border: 1px solid rgba(244,123,78,0.35); border-radius: 14px; padding: 14px; margin-bottom: 18px; display: flex; flex-direction: column; gap: 4px; }
    .ref-box strong { color: #FDBA74; font-size: 14px; }
    .ref-box span { color: #E2E8F0; font-size: 13px; }
    .ref-box code { background: rgba(0,0,0,0.35); padding: 2px 7px; border-radius: 6px; color: #FFFFFF; font-weight: 700; }
    .btn { display: block; text-align: center; padding: 13px 18px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 14px; margin-bottom: 10px; cursor: pointer; border: none; width: 100%; box-sizing: border-box; }
    .btn-primary { background: #10B981; color: #052E16; }
    .btn-secondary { background: rgba(255,255,255,0.06); color: #F8FAFC; border: 1px solid rgba(255,255,255,0.12); }
    .note { font-size: 12px; color: #64748B; margin-top: 10px; text-align: center; }
  </style>
</head>
<body>
  <main class="wrap">
    <section class="card">
      <span class="pill">Pockit Swapnil · Pocket Kit App v2.1.2 · Free Android APK</span>
      <h1>Download Pockit Student Expense Tracker</h1>
      <p class="sub">Install the official <strong>Pocket Kit</strong> Android APK by Swapnil — smart student budgeting, daily khoroch tracker, mess meal calculator, bKash/Nagad SMS parser &amp; ML risk coach.</p>
      __INVITE_BANNER__
      <a id="apkBtn" class="btn btn-primary" href="https://github.com/Swapnil-360/pockit-student-finance/releases/latest">Download Latest Android APK</a>
      <a class="btn btn-secondary" href="https://github.com/Swapnil-360/pockit-student-finance/releases/latest">View Release Notes on GitHub</a>
      <p class="note">After opening Pockit, it automatically updates to v2.1.2 via OTA.</p>
    </section>
  </main>
  <script>
    fetch('https://api.github.com/repos/Swapnil-360/pockit-student-finance/releases/latest')
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(d){
        if (!d || !Array.isArray(d.assets)) return;
        var apk = d.assets.find(function(a){ return (a.name || '').toLowerCase().endsWith('.apk'); });
        if (apk && apk.browser_download_url) {
          var el = document.getElementById('apkBtn');
          el.href = apk.browser_download_url;
          el.textContent = 'Direct Download APK (v2.1.2 Ready)';
        }
      }).catch(function(){});
  </script>
</body>
</html>"""
    html = (
        html.replace("__INVITE_BANNER__", invite_banner)
        .replace("__PAGE_TITLE__", og_title)
        .replace("__OG_TITLE__", og_title)
        .replace("__OG_DESC__", og_desc)
        .replace("__CANONICAL_URL__", canonical_url)
    )
    return HTMLResponse(content=html)


_STATIC_DIR = Path(__file__).resolve().parent / "static"


@app.get("/og-image.png")
def serve_og_image():
    og_path = _STATIC_DIR / "og-banner.png"
    if not og_path.exists():
        raise HTTPException(status_code=404, detail="OG banner not found")
    return FileResponse(
        path=str(og_path),
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/favicon.png")
@app.get("/favicon.ico")
def serve_favicon():
    fav_path = _STATIC_DIR / "favicon.png"
    if not fav_path.exists():
        raise HTTPException(status_code=404, detail="Favicon not found")
    return FileResponse(
        path=str(fav_path),
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/", response_class=HTMLResponse)
def landing_page():
    return HTMLResponse(content=_LANDING_HTML)


@app.get("/robots.txt", response_class=HTMLResponse)
def robots_txt():
    content = (
        "User-agent: *\n"
        "Allow: /\n"
        "Allow: /download\n"
        "Allow: /privacy\n"
        "Allow: /og-image.png\n"
        "Allow: /favicon.png\n"
        "Allow: /favicon.ico\n"
        "Disallow: /api/\n"
        "Disallow: /admin/\n"
        "Sitemap: https://pockit-backend-eppq.onrender.com/sitemap.xml\n"
    )
    return HTMLResponse(content=content, media_type="text/plain")


@app.get("/sitemap.xml", response_class=HTMLResponse)
def sitemap_xml():
    xml = """<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://pockit-backend-eppq.onrender.com/</loc>
    <lastmod>2026-12-05</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://pockit-backend-eppq.onrender.com/download</loc>
    <lastmod>2026-12-05</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://pockit-backend-eppq.onrender.com/privacy</loc>
    <lastmod>2026-11-26</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>"""
    return HTMLResponse(content=xml, media_type="application/xml")


@app.get("/google75bd03afcad13aba.html", response_class=HTMLResponse)
def google_site_verification():
    return HTMLResponse(content="google-site-verification: google75bd03afcad13aba.html", media_type="text/html")


_admin_dist = Path(__file__).resolve().parent.parent / "admin-panel" / "dist"
if _admin_dist.exists():
    app.mount("/admin", StaticFiles(directory=str(_admin_dist), html=True), name="admin-panel")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=HOST, port=PORT, reload=False)
