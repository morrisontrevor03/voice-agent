import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Phone Interview",
  description: "Practice phone interviews with an AI recruiter",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 min-h-screen">
        <header className="bg-white border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-6 py-4">
            <h1 className="text-xl font-semibold text-gray-900">
              AI Recruiter Interview
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Get a realistic phone screening — tailored to your resume and the job
            </p>
          </div>
        </header>
        <main className="max-w-4xl mx-auto px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
