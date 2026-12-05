import { useLife } from "./context";
import { ProfileForm } from "./chart";
import { Page, CardTitle } from "./kit";
export default function SettingsPage() {
  const { profile, setProfile, ready } = useLife();
  return <Page kicker="Preferences" title="Settings">
    <section><CardTitle>Edit birth data</CardTitle><ProfileForm key={ready ? "loaded" : "boot"} profile={profile} onSave={setProfile} /></section>
    <section className="border-t border-border pt-5 space-y-2">
      <CardTitle>Sports account</CardTitle>
      <p className="text-sm text-muted-foreground">Picks and people edits stay on this device. Cloud sync is not connected in this preview.</p>
    </section>
  </Page>;
}