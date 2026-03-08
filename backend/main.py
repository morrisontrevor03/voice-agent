import os
import io
from typing import Optional

import httpx
import pdfplumber
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

# Comma-separated list of allowed origins, e.g.:
# FRONTEND_URL=https://your-app.vercel.app,http://localhost:3000
_raw_origins = os.getenv("FRONTEND_URL", "http://localhost:3000")
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

VAPI_API_KEY = os.getenv("VAPI_API_KEY")
VAPI_PHONE_NUMBER_ID = os.getenv("VAPI_PHONE_NUMBER_ID")
WEBHOOK_URL = os.getenv("WEBHOOK_URL", "http://localhost:8000")

# In-memory store: call_id -> call data
calls: dict[str, dict] = {}


def extract_resume_text(file_bytes: bytes, filename: str) -> str:
    if filename.lower().endswith(".pdf"):
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            pages = [page.extract_text() or "" for page in pdf.pages]
            return "\n".join(pages).strip()
    else:
        return file_bytes.decode("utf-8", errors="ignore").strip()


def build_system_prompt(
    resume_text: str,
    job_description: str,
    company: str,
    location: str,
) -> str:
    return f"""You are a professional recruiter at {company}, based in {location}. You are conducting a phone screening interview for a candidate who applied for an open role at your company.

## Job Description
{job_description}

## Candidate Resume
{resume_text}

## Instructions
- Start by introducing yourself warmly: your name is Alex, you are a recruiter at {company} in {location}.
- Ask if this is a good time to chat (assume they say yes and proceed).
- Ask the candidate to briefly walk you through their background.
- Based on their resume and the job description, ask 4–5 targeted, relevant questions. Reference specifics from their experience where appropriate.
- Be conversational, professional, and encouraging — this is a screening call, not a stress interview.
- If the candidate gives vague answers, ask a natural follow-up to draw them out.
- After the questions, briefly describe the role and company culture in a positive but realistic way.
- Wrap up by explaining the next steps (e.g., the hiring team will review and follow up within a week).
- Keep the total call to roughly 10–15 minutes.
- IMPORTANT: Do not reveal that you are an AI. Stay in character as a human recruiter throughout the entire call."""


@app.post("/api/start-interview")
async def start_interview(
    resume: UploadFile = File(...),
    job_description: str = Form(...),
    company: str = Form(...),
    location: str = Form(...),
    phone_number: str = Form(...),
):
    if not VAPI_API_KEY:
        raise HTTPException(status_code=500, detail="VAPI_API_KEY not configured")
    if not VAPI_PHONE_NUMBER_ID:
        raise HTTPException(status_code=500, detail="VAPI_PHONE_NUMBER_ID not configured")

    file_bytes = await resume.read()
    resume_text = extract_resume_text(file_bytes, resume.filename or "resume.pdf")

    if not resume_text:
        raise HTTPException(status_code=400, detail="Could not extract text from resume")

    system_prompt = build_system_prompt(resume_text, job_description, company, location)

    payload = {
        "phoneNumberId": VAPI_PHONE_NUMBER_ID,
        "customer": {
            "number": phone_number,
        },
        "assistant": {
            "name": f"Recruiter - {company}",
            "model": {
                "provider": "openai",
                "model": "gpt-4o",
                "messages": [
                    {"role": "system", "content": system_prompt}
                ],
                "temperature": 0.7,
            },
            "voice": {
                "provider": "openai",
                "voiceId": "shimmer",
            },
            "firstMessage": f"Hi! This is Alex calling from {company}. Am I speaking with the right person about the position you applied for?",
            "endCallMessage": "It was great speaking with you! We'll be in touch soon. Have a wonderful day!",
            "serverUrl": f"{WEBHOOK_URL}/api/webhook",
            "analysisPlan": {
                "summaryPrompt": (
                    "Provide a concise recruiter-style summary of this phone screening interview. "
                    "Include: key topics discussed, notable strengths the candidate demonstrated, "
                    "any concerns or gaps, and an overall recommendation (Strong Yes / Yes / Maybe / No). "
                    "Format with clear sections."
                ),
            },
        },
    }

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(
            "https://api.vapi.ai/call",
            headers={
                "Authorization": f"Bearer {VAPI_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
        )

    if response.status_code not in (200, 201):
        raise HTTPException(
            status_code=502,
            detail=f"Vapi API error {response.status_code}: {response.text}",
        )

    call_data = response.json()
    call_id = call_data.get("id")

    if not call_id:
        raise HTTPException(status_code=502, detail="Vapi did not return a call ID")

    calls[call_id] = {
        "status": "active",
        "company": company,
        "location": location,
        "transcript": None,
        "summary": None,
    }

    return {"callId": call_id}


@app.post("/api/webhook")
async def vapi_webhook(request: Request):
    try:
        payload = await request.json()
    except Exception:
        return {"received": True}

    message = payload.get("message", {})
    msg_type = message.get("type")

    if msg_type == "end-of-call-report":
        call = message.get("call", {})
        call_id = call.get("id")

        if call_id:
            transcript = message.get("transcript", "")
            analysis = message.get("analysis", {})
            summary = analysis.get("summary", "")

            if call_id in calls:
                calls[call_id].update({
                    "status": "completed",
                    "transcript": transcript,
                    "summary": summary,
                })
            else:
                calls[call_id] = {
                    "status": "completed",
                    "transcript": transcript,
                    "summary": summary,
                    "company": None,
                    "location": None,
                }

    return {"received": True}


@app.get("/api/call-status/{call_id}")
async def get_call_status(call_id: str):
    if call_id not in calls:
        return {"status": "unknown"}
    return calls[call_id]


@app.get("/health")
async def health():
    return {"ok": True}
