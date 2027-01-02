import type { Metadata } from "next";
import { FormHead } from "@/components/form-head";
import { InviteMaker } from "@/components/invite";
import { ConfirmButton } from "@/components/ui";
import { cancelInvite, leaveVehicle, removePerson } from "@/lib/actions";
import { vehiclePage } from "@/lib/pages";
import { datesFor, invitesFor, peopleFor } from "@/lib/store";
import { formatDate } from "@/lib/units";

export const metadata: Metadata = { title: "Share this car" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user, vehicle: v } = await vehiclePage(params);
  const people = peopleFor(user.id, v.id);
  const owner = v.role === "owner";
  const pending = owner ? invitesFor(user.id, v.id) : [];
  return (
    <>
      <FormHead v={v} title="Share this car" />
      <div className="mt-4 space-y-4 lg:max-w-3xl">
        <section className="panel p-5 sm:p-7">
          <h2 className="mb-2">Who’s on it</h2>
          <ul className="divide-y divide-line">
            {people.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-words"><strong>{p.name}</strong>{p.id === user.id && " (you)"}<span className="block text-sm text-muted">{p.role === "owner" ? "Owner" : "Can add, edit and delete entries"}</span></span>
                {owner && p.id !== user.id && <ConfirmButton label="Remove" confirm={`Remove ${p.name}`} question={`${p.name} won’t see this car any more. What they logged stays.`} action={removePerson.bind(null, v.id, p.id)} />}
              </li>
            ))}
          </ul>
          {!owner && (
            <div className="mt-4 border-t border-line pt-5">
              <ConfirmButton label="Leave this car" confirm="Leave it" question="It will go from your garage. What you logged stays with the car, and you’d need a new link to come back." action={leaveVehicle.bind(null, v.id)} after="/garage" />
            </div>
          )}
        </section>
        {owner && (
          <section className="panel p-5 sm:p-7">
            <h2>Invite someone</h2>
            <p className="mt-1 mb-4">Make a link and send it to them. Whoever opens it first can join, so send it only to the person it’s for. They’ll see this car’s whole history and can add, edit and delete entries. Only you can change the car itself.</p>
            <InviteMaker vehicleId={v.id} car={v.name} />
            {pending.length > 0 && (
              <>
                <h3 className="mt-6 font-bold">Unused links</h3>
                <ul className="divide-y divide-line">
                  {pending.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span>Works until {formatDate(datesFor(user.id)(i.expiresAt))}</span>
                      <ConfirmButton label="Cancel link" confirm="Cancel it" question="Stop this link from working?" action={cancelInvite.bind(null, v.id, i.id)} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}
