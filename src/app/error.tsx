"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-20">
      <h1>This page didn’t load</h1>
      <p className="mt-2 mb-6">Your records are safe. Check your connection and try again.</p>
      <button className="btn btn-main" onClick={reset}>Try again</button>
    </main>
  );
}
