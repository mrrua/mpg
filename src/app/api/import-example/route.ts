import Papa from "papaparse";
import { currentUser } from "@/lib/auth";
import { exampleFile } from "@/lib/csv";
import { getCategories, getPrefs } from "@/lib/store";

/** The layout the import expects, with sample entries in the account's own units and category names. */
export async function GET() {
  const user = await currentUser();
  if (!user) return new Response("Log in first", { status: 401 });
  // The leading mark tells Excel the file is UTF-8.
  return new Response(`\ufeff${Papa.unparse(exampleFile(getPrefs(user.id), getCategories(user.id)))}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="mpg-example.csv"', "Cache-Control": "no-store" },
  });
}
