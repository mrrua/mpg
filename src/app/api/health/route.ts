import { sql } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    db.select({ n: sql<number>`count(*)` }).from(categories).get();
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Health check failed:", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
