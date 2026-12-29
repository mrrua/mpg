"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { acceptInvite, createInvite } from "@/lib/actions";
import { announce } from "./saved-note";
import { ErrorNote, Field, Submit, useSave } from "./ui";

export function InviteMaker({ vehicleId, car }: { vehicleId: string; car: string }) {
  const [link, setLink] = useState("");
  const { pending, problem, save } = useSave();
  return (
    <div className="space-y-4">
      {link && (
        <>
          <Field label="Invite link" readOnly value={link} onFocus={(e) => e.target.select()} hint="Works once, for 7 days. Copy it now, because it won’t be shown again." />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-main" onClick={async () => {
              try { await navigator.clipboard.writeText(link); announce("Link copied"); } catch { announce("Couldn’t copy. Select the link instead"); }
            }}>Copy link</button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              // Closing the share sheet counts as an error, but nothing went wrong.
              <button type="button" className="btn" onClick={() => navigator.share({ title: `${car} on mpg`, url: link }).catch(() => {})}>Send it</button>
            )}
          </div>
        </>
      )}
      <Submit type="button" className={link ? "btn" : "btn btn-main"} pending={pending} busy="Making a link" onClick={async () => {
        const r = await save(() => createInvite(vehicleId));
        if (r) setLink(`${window.location.origin}/invite/${r.token}`);
      }}>{link ? "Make another link" : "Make an invite link"}</Submit>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}

export function JoinButton({ token, car }: { token: string; car: string }) {
  const { pending, problem, save } = useSave();
  const router = useRouter();
  return (
    <div className="space-y-4">
      <Submit className="btn btn-main min-h-14 w-full text-lg" pending={pending} busy="Joining" onClick={async () => {
        const r = await save(() => acceptInvite(token));
        if (r) router.push(`/vehicles/${r.vehicleId}`);
      }}><span className="min-w-0 break-words">Add {car} to my garage</span></Submit>
      <ErrorNote>{problem?.error}</ErrorNote>
    </div>
  );
}
