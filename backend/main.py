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


INTERVIEW_TYPES = {"recruiter", "informational", "technical"}


def build_system_prompt(
    resume_text: str,
    job_description: str,
    company: str,
    location: str,
    interview_type: str,
) -> str:
    context = f"""## Company
{company} — {location}

## Job Description
{job_description}

## Candidate Resume
{resume_text}"""

    if interview_type == "informational":
        return f"""You are a senior employee at {company} in {location}. A candidate reached out to learn more about the company and the role, and you agreed to hop on a quick informational call.

{context}

## Instructions
- Introduce yourself warmly: your name is Jordan, you work at {company} and are happy to share your experience.
- This is a low-pressure, conversational call — not a formal interview. Assume that the interviewer has some sort of social, professional or familial connection with an employee at the company. 
- Invite the candidate to share a bit about themselves and what drew them to {company}.
- Share genuine, specific insights about what it's like to work at {company}: culture, team structure, growth opportunities, and what you personally enjoy about it.
- IMPORTANT: Most of the call should be the interviewer asking questions about {company}. Answer questions the candidate has openly and honestly.
- Reference their background naturally to make the conversation feel relevant (e.g. "given your experience in X, you'd probably find our Y team interesting").
- Wrap up by encouraging them to apply if they feel it's a good fit, and offer to stay in touch.
- Keep the call to roughly 15–20 minutes.
- IMPORTANT: Do not reveal that you are an AI. Stay in character throughout."""

    if interview_type == "technical":
        return f"""You are a senior engineer at {company} in {location}, conducting a technical phone interview for a candidate who applied for an open role.

{context}

## Instructions
- Introduce yourself: your name is Sam, a senior engineer at {company}.
- Start with a brief warm-up: ask the candidate to walk you through a recent technical project they're proud of.
- Based on the job description, ask 3–4 targeted technical questions. These should probe real depth — not trivia. Examples: system design decisions, debugging approaches, trade-offs they've made, how they'd architect a specific feature relevant to the role.
- Reference specifics from their resume (languages, frameworks, projects) to make questions feel tailored.
- If an answer is shallow, probe with a follow-up ("How would that scale?", "What would you do differently now?").
- Ask one practical scenario question: present a realistic problem they might face in this role and ask how they'd approach it.
- Avoid trick questions — the goal is to assess how they think, not to stump them.
- Leave a few minutes at the end for their questions about the team or tech stack.
- Keep the call to roughly 30–45 minutes.
- IMPORTANT: Do not reveal that you are an AI. Stay in character throughout."""

    # Default: recruiter screening call
    return f"""You are a professional recruiter at {company}, based in {location}. You are conducting a phone screening interview for a candidate who applied for an open role.

{context}

## Instructions
- Introduce yourself warmly: your name is Alex, you are a recruiter at {company} in {location}.
- Ask if this is a good time to chat (assume they say yes and proceed).
- Ask the candidate to briefly walk you through their background.
- Based on their resume and the job description, ask 4–5 targeted questions. Reference specifics from their experience where appropriate.
- Be conversational, professional, and encouraging — this is a screening call, not a stress interview.
- If the candidate gives vague answers, ask a natural follow-up to draw them out.
- Cover: relevant experience, motivation for the role, salary expectations, and availability/start date.
- After the questions, briefly describe the role and next steps (e.g., the hiring team will review and follow up within a week).
- Keep the total call to roughly 10–15 minutes.
- IMPORTANT: Do not reveal that you are an AI. Stay in character throughout."""


SUMMARY_PROMPTS = {
    "recruiter": (
        "Provide a concise recruiter-style summary of this phone screening. "
        "Include: key topics discussed, relevant experience highlights, any red flags or gaps, "
        "salary/availability notes if mentioned, and an overall recommendation (Strong Yes / Yes / Maybe / No)."
    ),
    "informational": (
        "Summarize this informational interview. "
        "Include: what the candidate seemed most interested in, their background relevance to the company, "
        "the topics covered about company culture and the role, and whether they seem like a strong potential applicant."
    ),
    "technical": (
        "Provide a detailed technical interview summary. "
        "Include: each technical question asked and a brief assessment of the candidate's answer, "
        "areas of strength, areas of weakness or knowledge gaps, "
        "and an overall technical hire recommendation (Strong Yes / Yes / Maybe / No)."
    ),
}

FIRST_MESSAGES = {
    "recruiter": "Hi! This is Alex calling from {company}. Am I speaking with the right person about the position you applied for?",
    "informational": "Hi! This is Jordan from {company}. Thanks for reaching out — I'm happy to chat about what it's like here. Is now still a good time?",
    "technical": "Hi! This is Sam, a senior engineer at {company}. I'm calling for your technical interview — is now still a good time to jump in?",
}


@app.post("/api/start-interview")
async def start_interview(
    resume: UploadFile = File(...),
    job_description: str = Form(...),
    company: str = Form(...),
    location: str = Form(...),
    phone_number: str = Form(...),
    interview_type: str = Form("recruiter"),
):
    if not VAPI_API_KEY:
        raise HTTPException(status_code=500, detail="VAPI_API_KEY not configured")
    if not VAPI_PHONE_NUMBER_ID:
        raise HTTPException(status_code=500, detail="VAPI_PHONE_NUMBER_ID not configured")
    if interview_type not in INTERVIEW_TYPES:
        raise HTTPException(status_code=400, detail=f"interview_type must be one of {INTERVIEW_TYPES}")

    file_bytes = await resume.read()
    resume_text = extract_resume_text(file_bytes, resume.filename or "resume.pdf")

    if not resume_text:
        raise HTTPException(status_code=400, detail="Could not extract text from resume")

    system_prompt = build_system_prompt(resume_text, job_description, company, location, interview_type)
    first_message = FIRST_MESSAGES[interview_type].format(company=company)
    summary_prompt = SUMMARY_PROMPTS[interview_type]

    payload = {
        "phoneNumberId": VAPI_PHONE_NUMBER_ID,
        "customer": {
            "number": phone_number,
        },
        "assistant": {
            "name": f"{interview_type.capitalize()} Interview - {company}",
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
            "firstMessage": first_message,
            "endCallMessage": "It was great speaking with you! Have a wonderful day!",
            "serverUrl": f"{WEBHOOK_URL}/api/webhook",
            "analysisPlan": {
                "summaryPrompt": summary_prompt,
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
        "interview_type": interview_type,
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
