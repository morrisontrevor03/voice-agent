"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";

type InterviewType = "recruiter" | "informational" | "technical";

const INTERVIEW_OPTIONS: {
  value: InterviewType;
  label: string;
  description: string;
  duration: string;
}[] = [
  {
    value: "recruiter",
    label: "Recruiter Screen",
    description: "Standard phone screening with an HR recruiter. Covers your background, motivation, and basic fit.",
    duration: "~10–15 min",
  },
  {
    value: "informational",
    label: "Informational Interview",
    description: "Casual chat with a company employee to learn about the role and culture. Low pressure.",
    duration: "~15–20 min",
  },
  {
    value: "technical",
    label: "Technical Interview",
    description: "In-depth technical call with an engineer. Covers system design, problem solving, and role-specific skills.",
    duration: "~30–45 min",
  },
];

export default function InterviewForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [interviewType, setInterviewType] = useState<InterviewType>("recruiter");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!resumeFile) {
      setError("Please upload your resume.");
      return;
    }

    setLoading(true);

    const formData = new FormData();
    formData.append("resume", resumeFile);
    formData.append("company", company);
    formData.append("location", location);
    formData.append("job_description", jobDescription);
    formData.append("phone_number", phoneNumber);
    formData.append("interview_type", interviewType);

    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
      const res = await fetch(`${backendUrl}/api/start-interview`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || "Something went wrong");
      }

      router.push(`/results/${data.callId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {/* Interview type */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
        <h2 className="font-semibold text-gray-800">Interview Type</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {INTERVIEW_OPTIONS.map((opt) => {
            const selected = interviewType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setInterviewType(opt.value)}
                className={`text-left rounded-lg border-2 p-4 transition-colors ${
                  selected
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <p className={`text-sm font-semibold ${selected ? "text-blue-700" : "text-gray-800"}`}>
                  {opt.label}
                </p>
                <p className="text-xs text-gray-500 mt-1 leading-snug">{opt.description}</p>
                <p className={`text-xs font-medium mt-2 ${selected ? "text-blue-500" : "text-gray-400"}`}>
                  {opt.duration}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Job details */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="font-semibold text-gray-800">Job Details</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Acme Corp"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Location <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. San Francisco, CA"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Job Description <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            rows={8}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the full job description here..."
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          />
        </div>
      </div>

      {/* Resume */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="font-semibold text-gray-800">Your Resume</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Upload Resume (PDF or .txt) <span className="text-red-500">*</span>
          </label>
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors"
          >
            {resumeFile ? (
              <p className="text-sm text-blue-600 font-medium">{resumeFile.name}</p>
            ) : (
              <p className="text-sm text-gray-500">
                Click to upload or drag & drop your resume
              </p>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt"
              className="hidden"
              onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
      </div>

      {/* Phone */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="font-semibold text-gray-800">Contact</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Your Phone Number <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            required
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+1 (555) 000-0000"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-400 mt-1">
            Include country code, e.g. +1 for US/Canada
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 rounded-xl transition-colors text-sm"
      >
        {loading ? "Placing call..." : "Start Interview →"}
      </button>
    </form>
  );
}
