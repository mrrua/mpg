import { currentUser } from "@/lib/auth";
import { calendarFile, reminderState } from "@/lib/reminders";
import { datesFor, garageFor, getPrefs } from "@/lib/store";

/** One reminder as a calendar event, so a phone's own calendar can give the alert. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response("Log in first", { status: 401 });
  const q = new URL(request.url).searchParams;
  const v = garageFor(user.id).find((g) => g.id === q.get("vehicle"));
  const r = v?.reminders.find((x) => x.id === q.get("reminder"));
  if (!v || !r) return new Response("That reminder isn’t in your garage", { status: 404 });
  const now = new Date();
  const file = calendarFile(reminderState(r, v.metric, v.events, datesFor(user.id)(now)), v.name, getPrefs(user.id), now);
  if (!file) return new Response("There’s no date for this reminder yet", { status: 404 });
  return new Response(file, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="mpg-reminder.ics"', "Cache-Control": "no-store" },
  });
}
