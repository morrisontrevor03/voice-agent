"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import TranscriptView from "@/components/TranscriptView";

type CallStatus = {
  status: "active" | "completed" | "unknown";
  transcript: string | null;
  summary: string | null;
  company: string | null;
  location: string | null;
};

const POLL_INTERVAL_MS = 5000;

export default function ResultsPage() {
  const { callId } = useParams<{ callId: string }>();
  const router = useRouter();

  const [data, setData] = useState<CallStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      try {
        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
        const res = await fetch(`${backendUrl}/api/call-status/${callId}`);
        if (!res.ok) throw new Error("Failed to fetch call status");
        const json: CallStatus = await res.json();

        if (!cancelled) {
          setData(json);

          if (json.status !== "completed") {
            setTimeout(poll, POLL_INTERVAL_MS);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      }
    };

    poll();
    return () => {
      cancelled = true;
    };
  }, [callId]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-5 py-4">
          <p className="font-medium">Error</p>
          <p className="text-sm mt-1">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            {data?.status === "completed" ? "Interview Complete" : "Interview in Progress"}
          </h2>
          {data?.company && (
            <p className="text-gray-500 text-sm mt-0.5">
              {data.company} — {data.location}
            </p>
          )}
        </div>
        <button
          onClick={() => router.push("/")}
          className="text-sm text-blue-600 hover:underline"
        >
          ← New Interview
        </button>
      </div>

      {/* In progress state */}
      {data?.status !== "completed" && (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <PhoneRingIcon />
            </div>
          </div>
          <p className="font-semibold text-gray-800">
            {data?.status === "unknown"
              ? "Waiting for call to start..."
              : "Call is in progress"}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            This page will automatically update when the interview ends.
          </p>
          <PulsingDots />
        </div>
      )}

      {/* Completed */}
      {data?.status === "completed" && data.transcript && (
        <TranscriptView
          transcript={data.transcript}
          summary={data.summary ?? ""}
          company={data.company}
        />
      )}

      {data?.status === "completed" && !data.transcript && (
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl px-5 py-4 text-sm">
          The call has ended but the transcript is not available yet. Please refresh in a moment.
        </div>
      )}
    </div>
  );
}

function PhoneRingIcon() {
  return (
    <svg
      className="w-6 h-6 text-blue-600 animate-pulse"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
      />
    </svg>
  );
}

function PulsingDots() {
  return (
    <div className="flex justify-center gap-1.5 mt-4">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-2 h-2 rounded-full bg-blue-400 animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}
