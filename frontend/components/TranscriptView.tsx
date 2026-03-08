"use client";

type Message = {
  role: string;
  message: string;
  time?: number;
};

type Props = {
  transcript: string;
  summary: string;
  company: string | null;
};

function parseTranscript(raw: string): Message[] {
  // Vapi transcript format: "AI: ...\nUser: ...\n..."
  // Try to parse line-by-line; fall back to raw display.
  const lines = raw.split(/\n/).filter((l) => l.trim());
  const messages: Message[] = [];

  for (const line of lines) {
    const aiMatch = line.match(/^(AI|Assistant|Bot):\s*(.+)$/i);
    const userMatch = line.match(/^(User|Customer|Human):\s*(.+)$/i);

    if (aiMatch) {
      messages.push({ role: "ai", message: aiMatch[2] });
    } else if (userMatch) {
      messages.push({ role: "user", message: userMatch[2] });
    } else if (messages.length > 0) {
      // continuation of previous message
      messages[messages.length - 1].message += " " + line;
    }
  }

  return messages;
}

export default function TranscriptView({ transcript, summary, company }: Props) {
  const messages = parseTranscript(transcript);

  return (
    <div className="space-y-8">
      {/* Summary */}
      {summary && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-800 mb-3">Interview Summary</h2>
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
            {summary}
          </div>
        </div>
      )}

      {/* Transcript */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4">Full Transcript</h2>

        {messages.length > 0 ? (
          <div className="space-y-4">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-3 ${msg.role === "ai" ? "" : "flex-row-reverse"}`}
              >
                {/* Avatar */}
                <div
                  className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-semibold ${
                    msg.role === "ai"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {msg.role === "ai" ? (company?.[0]?.toUpperCase() ?? "A") : "You"}
                </div>

                {/* Bubble */}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === "ai"
                      ? "bg-blue-50 text-gray-800 rounded-tl-sm"
                      : "bg-gray-100 text-gray-800 rounded-tr-sm"
                  }`}
                >
                  {msg.message}
                </div>
              </div>
            ))}
          </div>
        ) : (
          // Raw fallback if parsing fails
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed font-mono bg-gray-50 rounded-lg p-4">
            {transcript}
          </div>
        )}
      </div>
    </div>
  );
}
