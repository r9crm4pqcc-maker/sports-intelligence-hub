import { Component, createContext, Suspense, useContext, useEffect, useState, type ReactNode } from "react";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import venues from "@/lib/sports-venue-suggestions.json";
export type LuckySetting = { entity_kind: string; entity_name: string; lucky_number: number; source_note: string };
export type VenueSetting = { venue_name: string; longitude: number; regulation_minutes: number; source_note: string };
const EMPTY: { lucky: LuckySetting[]; venues: VenueSetting[]; userId: string | null } = { lucky: [], venues: [], userId: null };
const DepthContext = createContext(EMPTY);
export const useSportsDepth = () => useContext(DepthContext);
const keyName = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const depthQuery = (userId: string) => queryOptions({ queryKey: ["sports-depth", userId], queryFn: async () => {
  const lucky: LuckySetting[] = [], venues: VenueSetting[] = [];
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.from("sports_lucky_numbers").select("entity_kind,entity_name,lucky_number,source_note").eq("user_id", userId).order("entity_kind").order("entity_name").range(offset, offset + 199);
    if (error) throw new Error("Custom numbers could not be loaded.");
    if (!data?.length) break; lucky.push(...data); offset += data.length;
  }
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.from("sports_venue_settings").select("venue_name,longitude,regulation_minutes,source_note").eq("user_id", userId).order("venue_name").range(offset, offset + 199);
    if (error) throw new Error("Solar settings could not be loaded.");
    if (!data?.length) break; venues.push(...data); offset += data.length;
  }
  return { lucky, venues, userId };
} });
class DepthBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <><p role="alert" className="p-4 text-destructive">Custom sports settings are unavailable. Reload to retry; these readings omit your overrides.</p>{this.props.fallback}</> : this.props.children; }
}
function LoadedDepth({ userId, children }: { userId: string; children: ReactNode }) {
  const { data } = useSuspenseQuery(depthQuery(userId));
  return <DepthContext.Provider value={data}>{children}</DepthContext.Provider>;
}
export function SportsDepthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => { let live = true, changed = false; void supabase.auth.getSession().then(({ data }) => { if (live && !changed) setUserId(data.session?.user.id ?? null); }); const { data } = supabase.auth.onAuthStateChange((_event, session) => { changed = true; setUserId(session?.user.id ?? null); }); return () => { live = false; data.subscription.unsubscribe(); }; }, []);
  if (userId === undefined) return <p className="p-4 text-muted-foreground">Loading account settings…</p>;
  return userId ? <DepthBoundary key={userId} fallback={children}><Suspense fallback={<p className="p-4 text-muted-foreground">Loading custom sports settings…</p>}><LoadedDepth userId={userId}>{children}</LoadedDepth></Suspense></DepthBoundary> : <DepthContext.Provider value={EMPTY}>{children}</DepthContext.Provider>;
}
const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
export function SportsDepthSettings() {
  const settings = useSportsDepth(), client = useQueryClient();
  const [kind, setKind] = useState("person"), [name, setName] = useState(""), [number, setNumber] = useState(""), [note, setNote] = useState("");
  const [venue, setVenue] = useState(""), [longitude, setLongitude] = useState(""), [duration, setDuration] = useState("180"), [source, setSource] = useState("");
  const [notice, setNotice] = useState("");
  const save = useMutation({ mutationFn: async (action: "lucky" | "venue" | { remove: "lucky" | "venue"; name: string; kind?: string }) => {
    if (!settings.userId) throw new Error("Sign in in Settings to save these readings.");
    let error;
    if (typeof action === "object") {
      if (action.remove === "lucky") ({ error } = await supabase.from("sports_lucky_numbers").delete().eq("user_id", settings.userId).eq("entity_name", action.name).eq("entity_kind", action.kind!));
      else ({ error } = await supabase.from("sports_venue_settings").delete().eq("user_id", settings.userId).eq("venue_name", action.name));
    } else if (action === "lucky") {
      const n = Number(number); if (!keyName(name) || !Number.isInteger(n) || n < 1 || n > 999 || !note.trim()) throw new Error("Enter a name, a whole number from 1–999 and a source note.");
      ({ error } = await supabase.from("sports_lucky_numbers").upsert({ user_id: settings.userId, entity_kind: kind, entity_name: keyName(name), lucky_number: n, source_note: note.trim() }));
    } else {
      const lon = Number(longitude), mins = Number(duration);
      if (!keyName(venue) || !longitude.trim() || !Number.isFinite(lon) || Math.abs(lon) > 180 || !Number.isInteger(mins) || mins < 1 || mins > 600 || !source.trim()) throw new Error("Enter a venue, longitude from −180 to 180, duration from 1–600 minutes and a source note.");
      ({ error } = await supabase.from("sports_venue_settings").upsert({ user_id: settings.userId, venue_name: keyName(venue), longitude: lon, regulation_minutes: mins, source_note: source.trim() }));
    }
    if (error) throw new Error("Settings were not saved. Please retry.");
  }, onSuccess: async () => { await client.invalidateQueries({ queryKey: ["sports-depth", settings.userId] }); setNotice("Saved to your account. Pregame readings updated; completed-game results are unchanged."); }, onError: e => setNotice(e.message) });
  return <details className="rounded-xl border border-border bg-card p-4"><summary className="cursor-pointer font-semibold">Custom numbers & solar timing</summary>
    <p className="my-3 text-sm text-muted-foreground">Numbers only break the final seasoning tie. Solar time uses the Sun, not your phone clock. Neither guarantees a result.</p>
    {!settings.userId && <p className="mb-3 text-sm text-muted-foreground">Sign in in Settings to save custom sports settings.</p>}
    <div className="grid gap-5 md:grid-cols-2"><form className="space-y-2" onSubmit={e => { e.preventDefault(); save.mutate("lucky"); }}><h3 className="font-medium">Team or coach lucky number</h3>
      <select aria-label="Lucky-number entity type" className={field} value={kind} onChange={e => setKind(e.target.value)}><option value="person">Coach / player</option><option value="team">Team</option></select>
      <input aria-label="Lucky-number name" className={field} value={name} onChange={e => setName(e.target.value)} placeholder="Jim Harbaugh or Indianapolis Colts" required maxLength={150} />
      <input aria-label="Custom lucky number" type="number" min={1} max={999} step={1} className={field} value={number} onChange={e => setNumber(e.target.value)} required />
      <input aria-label="Lucky-number source note" className={field} value={note} onChange={e => setNote(e.target.value)} placeholder="Your confirmed observation or source" required />
      <Button type="submit" disabled={!settings.userId || save.isPending}>Save lucky number</Button>
      <button type="button" className="block text-xs text-primary underline" onClick={() => { setKind("person"); setName("Jim Harbaugh"); setNumber("13"); setNote("User-reported lucky 13; not independently verified."); }}>Use my Harbaugh 13 observation</button>
      {settings.lucky.map(r => <div className="text-sm" key={`${r.entity_kind}:${r.entity_name}`}>{r.entity_name} · {r.lucky_number} <span className="text-muted-foreground">({r.source_note})</span> <button type="button" disabled={save.isPending} aria-label={`Remove lucky number for ${r.entity_name}`} onClick={() => save.mutate({ remove: "lucky", name: r.entity_name, kind: r.entity_kind })} className="text-primary underline">Remove</button></div>)}
    </form><form className="space-y-2" onSubmit={e => { e.preventDefault(); save.mutate("venue"); }}><h3 className="font-medium">Stadium solar clock</h3>
      <select aria-label="Stadium coordinate suggestion" className={field} defaultValue="" onChange={e => { const v = venues.find(v => v.name === e.target.value); if (v) { setVenue(v.name); setLongitude(String(v.longitude)); setSource(v.source); } }}><option value="">Choose an NFL coordinate reference</option>{venues.map(v => <option key={v.name}>{v.name}</option>)}</select>
      <input aria-label="Solar stadium name" className={field} value={venue} onChange={e => setVenue(e.target.value)} placeholder="Exact stadium name on game card" required maxLength={150} />
      <input aria-label="Stadium longitude" type="number" step="any" min={-180} max={180} className={field} value={longitude} onChange={e => setLongitude(e.target.value)} required />
      <label className="block text-xs text-muted-foreground">Scheduled window in minutes (180 is the existing assumption, not an exact finish)<input aria-label="Scheduled game duration in minutes" type="number" min={1} max={600} className={field} value={duration} onChange={e => setDuration(e.target.value)} required /></label>
      <input aria-label="Stadium coordinate source note" className={field} value={source} onChange={e => setSource(e.target.value)} placeholder="Source for the longitude" required />
      <Button type="submit" disabled={!settings.userId || save.isPending}>Confirm solar settings</Button>
      <p className="text-xs text-muted-foreground">Reference coordinates require your confirmation. Neutral games use their actual stadium, never the home team's default.</p>
      {settings.venues.map(r => <div className="text-sm" key={r.venue_name}>{r.venue_name} · {r.longitude}° · {r.regulation_minutes} min <button type="button" disabled={save.isPending} aria-label={`Remove solar settings for ${r.venue_name}`} onClick={() => save.mutate({ remove: "venue", name: r.venue_name })} className="text-primary underline">Remove</button></div>)}
    </form></div>{notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
  </details>;
}
