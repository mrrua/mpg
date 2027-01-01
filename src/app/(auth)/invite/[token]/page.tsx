import type { Metadata } from "next";
import Link from "next/link";
import { Car } from "@/components/car";
import { JoinButton } from "@/components/invite";
import { currentUser } from "@/lib/auth";
import { invitePage, withNext } from "@/lib/next-page";
import { getPrefs, readInvite } from "@/lib/store";

export const metadata: Metadata = { title: "Invite", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const next = invitePage(`/invite/${token}`);
  const invite = next ? readInvite(token) : null;
  const user = await currentUser();
  if (!invite) return (
    <div className="space-y-5">
      <h1>This link doesn’t work any more</h1>
      <p>Invite links work once, for 7 days. Ask the car’s owner for a new one.</p>
      <Link className="btn" href={user ? "/garage" : "/"}>{user ? "Go to your garage" : "See what mpg does"}</Link>
    </div>
  );
  const [theirs, mine] = [getPrefs(invite.ownerId).currency, user && getPrefs(user.id).currency];
  return (
    <div className="space-y-5">
      <h1 className="break-words">{invite.from} wants to share a car with you</h1>
      <div data-paint={invite.paint} className="painted rounded-[28px] p-5">
        <p className="text-2xl font-extrabold break-words">{invite.name}</p>
        <Car body={invite.body} paint={invite.paint} road className="mx-auto mt-3 w-full max-w-72" />
      </div>
      <p>You’ll both see its whole history, and you can add, edit and delete entries. {invite.from} will see your name.</p>
      {mine && mine !== theirs && <p className="note-warn">{invite.from} logs costs in {theirs}, and your account uses {mine}. Amounts aren’t converted, so log this car’s costs in {theirs}.</p>}
      {user ? <JoinButton token={token} car={invite.name} /> : (
        <div className="grid gap-3">
          <Link className="btn btn-main min-h-14 text-lg" href={`/signup${withNext(next)}`}>Create an account to join</Link>
          <Link className="btn min-h-14 text-lg" href={`/login${withNext(next)}`}>I have one, log in</Link>
        </div>
      )}
    </div>
  );
}
