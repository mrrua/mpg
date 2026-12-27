import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-20">
      <h1>That page isn’t here</h1>
      <p className="mt-2 mb-6">It may have been deleted, or it belongs to another account.</p>
      <Link className="btn btn-main" href="/garage">Go to your garage</Link>
    </main>
  );
}
