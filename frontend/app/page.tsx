import InterviewForm from "@/components/InterviewForm";

export default function Home() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-900">Set Up Your Interview</h2>
        <p className="text-gray-500 mt-1 text-sm">
          Fill in the details below and we&apos;ll call you for a real-time AI phone screening.
        </p>
      </div>
      <InterviewForm />
    </div>
  );
}
