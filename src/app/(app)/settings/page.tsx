import type { Metadata } from "next";
import { DeleteAccountForm, LogoutButton, PasswordForm } from "@/components/auth-forms";
import { Categories, PrefsForm } from "@/components/settings-forms";
import { requireUser } from "@/lib/auth";
import { getCategories, getPrefs } from "@/lib/store";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const user = await requireUser();
  const cats = getCategories(user.id);
  return (
    <div className="max-w-2xl space-y-10">
      <h1>Settings</h1>
      <section><h2 className="mb-3">Units and currency</h2><PrefsForm initial={getPrefs(user.id)} /></section>
      <section>
        <h2 className="mb-3">Cost categories</h2>
        <Categories own={cats.filter((c) => c.userId).map((c) => ({ id: c.id, name: c.name }))} builtIn={cats.filter((c) => !c.userId).map((c) => c.name.toLowerCase())} />
      </section>
      <section><h2 className="mb-3">Password</h2><PasswordForm /></section>
      <section className="space-y-4">
        <h2>Account</h2>
        <p>Logged in as {user.email}</p>
        <LogoutButton />
        <DeleteAccountForm />
      </section>
    </div>
  );
}
