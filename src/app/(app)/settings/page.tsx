import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm, LogoutButton, PasswordForm } from "@/components/auth-forms";
import { Categories, PrefsForm } from "@/components/settings-forms";
import { Version } from "@/components/version";
import { requireUser } from "@/lib/auth";
import { getCategories, getPrefs, KEPT_DAYS } from "@/lib/store";

export const metadata: Metadata = { title: "Settings" };

const PANEL = "panel min-w-0 p-5 sm:p-7";

export default async function Settings() {
  const user = await requireUser();
  const cats = getCategories(user.id);
  return (
    <>
      <h1 className="mb-5">Settings</h1>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4 sm:space-y-5">
          <section className={PANEL}><h2 className="mb-4">Units and currency</h2><PrefsForm initial={getPrefs(user.id)} /></section>
          <section className={PANEL}>
            <h2 className="mb-3">Cost categories</h2>
            <Categories own={cats.filter((c) => c.userId === user.id).map((c) => ({ id: c.id, name: c.name }))} builtIn={cats.filter((c) => !c.userId).map((c) => c.name.toLowerCase())} />
          </section>
        </div>
        <div className="space-y-4 sm:space-y-5">
          <section className={`${PANEL} space-y-4`}>
            <h2>Account</h2>
            <p className="break-words">Logged in as {user.email}</p>
            <LogoutButton />
            <DeleteAccountForm />
          </section>
          <section className={PANEL}>
            <h2>Recently deleted</h2>
            <p className="mt-1 mb-4 text-muted">Entries, imports and vehicles can be brought back for {KEPT_DAYS} days.</p>
            <Link className="btn" href="/deleted">See what’s there</Link>
          </section>
          <section className={PANEL}><h2 className="mb-4">Password</h2><PasswordForm /></section>
        </div>
      </div>
      <Version className="mt-6 text-muted" />
    </>
  );
}
