"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormError, Input } from "@/components/ui/field";
import { api, ApiError } from "@/lib/client-api";
import { advanceFor } from "@/lib/booking/pricing";
import { shortDate } from "@/lib/format";
import { formatINR } from "@/lib/pricing";
import { cn } from "@/lib/cn";

export type StayRoomType = {
  id: number; name: string; bedType: string | null; maxOccupancy: number; pricePerNight: number; roomsTotal: number;
};

export type StayBookingCardProps = {
  listingId: number;
  title: string;
  advanceType: "percent" | "flat";
  advanceValue: number;
  minNights: number;
  roomTypes: StayRoomType[];
  /** Today in IST, computed on the server so client and server agree. */
  today: string;
};

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

export function StayBookingCard(p: StayBookingCardProps) {
  const router = useRouter();
  const [roomTypeId, setRoomTypeId] = useState(p.roomTypes[0]?.id ?? 0);
  const room = p.roomTypes.find((r) => r.id === roomTypeId) ?? p.roomTypes[0];
  const minCheckOut = (checkIn: string) => addDays(checkIn, Math.max(1, p.minNights));

  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [qty, setQty] = useState(1);
  const [guests, setGuests] = useState(1);

  const [step, setStep] = useState<"pick" | "details">("pick");
  const [checked, setChecked] = useState<{ min: number; nights: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", phone: "", email: "", terms: false, website: "" });

  const nights = checkIn && checkOut ? Math.max(0, diffDays(checkIn, checkOut)) : 0;
  const maxGuests = room ? room.maxOccupancy * qty : 1;
  const total = room ? room.pricePerNight * qty * nights : 0;
  const advance = useMemo(() => advanceFor(total, p.advanceType, p.advanceValue), [total, p.advanceType, p.advanceValue]);

  async function checkAvailability() {
    if (!room || !checkIn || !checkOut) return;
    setChecking(true); setError(""); setChecked(null);
    try {
      const res = await api<{ nights: { available: number }[] }>(`/api/public/listings/${p.listingId}/availability?from=${checkIn}&to=${checkOut}&roomTypeId=${room.id}`);
      const min = res.nights.length ? Math.min(...res.nights.map((n) => n.available)) : 0;
      setChecked({ min, nights: res.nights.length });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't check availability. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  const fits = checked !== null && checked.min >= qty && checked.nights > 0;

  async function reserve(e: React.FormEvent) {
    e.preventDefault();
    if (!room) return;
    setBusy(true); setError(""); setFields({});
    const body = {
      date: checkIn, checkOutDate: checkOut, roomTypeId: room.id, quantity: qty, guestsCount: guests,
      name: form.name, phone: form.phone, email: form.email, acceptTerms: form.terms, website: form.website,
    };
    try {
      const res = await api<{ token: string }>(`/api/public/listings/${p.listingId}/book`, { body });
      router.push(`/book/${res.token}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields ?? {});
        if (err.status === 409) setChecked(null);
      } else setError("Couldn't reserve that. Please try again.");
      setBusy(false);
    }
  }

  if (!room) return null;

  return (
    <section id="book" aria-labelledby="book-h" className="scroll-mt-24 rounded-2xl border border-navy/15 bg-white p-5 shadow-luxe">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-h" className="font-serif text-xl font-bold text-navy">{step === "pick" ? "Check dates" : "Your details"}</h2>
        <p className="text-sm tabular-nums text-navy/70"><strong className="text-lg text-navy">{formatINR(room.pricePerNight)}</strong> a night</p>
      </div>

      {step === "pick" ? (
        <div className="mt-4 space-y-5">
          {p.roomTypes.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-navy">Room type</legend>
              <div className="space-y-2">
                {p.roomTypes.map((r) => (
                  <button key={r.id} type="button" aria-pressed={r.id === roomTypeId}
                    onClick={() => { setRoomTypeId(r.id); setChecked(null); }}
                    className={cn("w-full rounded-lg border px-4 py-2.5 text-left transition", r.id === roomTypeId ? "border-navy bg-navy text-cream" : "border-navy/20 bg-white text-navy hover:border-navy/50")}>
                    <span className="block font-semibold">{r.name}{r.bedType ? ` · ${r.bedType}` : ""}</span>
                    <span className={cn("block text-xs", r.id === roomTypeId ? "text-cream/70" : "text-navy/60")}>{formatINR(r.pricePerNight)}/night · sleeps {r.maxOccupancy}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in" htmlFor="st-in">
              <Input id="st-in" type="date" min={p.today} value={checkIn}
                onChange={(e) => { const v = e.target.value; setCheckIn(v); setChecked(null); if (checkOut && checkOut <= v) setCheckOut(minCheckOut(v)); }} required />
            </Field>
            <Field label="Check-out" htmlFor="st-out">
              <Input id="st-out" type="date" min={checkIn ? minCheckOut(checkIn) : p.today} value={checkOut} disabled={!checkIn}
                onChange={(e) => { setCheckOut(e.target.value); setChecked(null); }} required />
            </Field>
          </div>
          {checkIn && checkOut && nights < Math.max(1, p.minNights) && (
            <p className="text-sm text-amber-800">This place needs a minimum stay of {p.minNights} night{p.minNights === 1 ? "" : "s"}.</p>
          )}

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-navy">How many rooms?</p>
              <p className="text-xs text-navy/60">Up to {room.roomsTotal} of this type</p>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Rooms">
              <button type="button" aria-label="One fewer" disabled={qty <= 1} onClick={() => { setQty((q) => q - 1); setChecked(null); }} className="flex h-11 w-11 items-center justify-center rounded-lg border border-navy/20 disabled:opacity-30"><Minus className="h-4 w-4" aria-hidden /></button>
              <output aria-live="polite" className="w-10 text-center text-lg font-bold tabular-nums">{qty}</output>
              <button type="button" aria-label="One more" disabled={qty >= room.roomsTotal} onClick={() => { setQty((q) => q + 1); setChecked(null); }} className="flex h-11 w-11 items-center justify-center rounded-lg border border-navy/20 disabled:opacity-30"><Plus className="h-4 w-4" aria-hidden /></button>
            </div>
          </div>

          <Field label="Total guests" htmlFor="st-guests" hint={`Up to ${maxGuests} for ${qty} room${qty === 1 ? "" : "s"}`}>
            <Input id="st-guests" inputMode="numeric" value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1))} />
          </Field>

          {error && <FormError>{error}</FormError>}

          {checked && (
            fits ? (
              <dl className="space-y-1.5 border-t border-navy/10 pt-4 text-[15px]">
                <div className="flex justify-between"><dt className="text-navy/70">{qty} room{qty === 1 ? "" : "s"} × {nights} night{nights === 1 ? "" : "s"}</dt><dd className="font-semibold tabular-nums">{formatINR(total)}</dd></div>
                <div className="flex justify-between"><dt className="font-semibold text-navy">Pay now to hold it</dt><dd className="text-lg font-bold tabular-nums text-green-600">{formatINR(advance)}</dd></div>
                <div className="flex justify-between"><dt className="text-navy/70">Pay at check-in</dt><dd className="tabular-nums text-navy/80">{formatINR(total - advance)}</dd></div>
              </dl>
            ) : (
              <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-navy">{checked.min === 0 ? "No rooms available for those dates." : `Only ${checked.min} room${checked.min === 1 ? "" : "s"} available for those dates.`} Try different dates or fewer rooms.</p>
            )
          )}

          {fits ? (
            <Button size="lg" className="w-full" onClick={() => { setStep("details"); setError(""); }}>Continue</Button>
          ) : (
            <Button size="lg" className="w-full" disabled={!checkIn || !checkOut || nights < Math.max(1, p.minNights) || checking}
              onClick={checkAvailability}>{checking ? "Checking…" : "Check availability"}</Button>
          )}
        </div>
      ) : (
        <form onSubmit={reserve} className="mt-4 space-y-5" noValidate>
          <p className="rounded-lg bg-navy/[0.04] px-3 py-2.5 text-sm text-navy">
            {qty} × {room.name}, <strong>{shortDate(checkIn)} – {shortDate(checkOut)}</strong> ({nights} night{nights === 1 ? "" : "s"}).{" "}
            <button type="button" onClick={() => setStep("pick")} className="font-semibold underline underline-offset-2">Change</button>
          </p>

          <Field label="Your name" htmlFor="st-name" error={fields.name}><Input id="st-name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <Field label="Mobile number" htmlFor="st-phone" hint="The host may call or WhatsApp you." error={fields.phone}>
              <Input id="st-phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email" htmlFor="st-email" hint="We'll send your booking link here." error={fields.email}>
              <Input id="st-email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </div>

          <Checkbox checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })}
            label={<>I agree to the <Link href="/terms" target="_blank" className="underline underline-offset-2">booking terms</Link></>}
            hint="You pay the advance directly to the host. The Adventure Mafia never holds your money." />

          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label></div>

          <FormError>{error}</FormError>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Reserving…" : `Reserve — pay ${formatINR(advance)} next`}</Button>
          <p className="text-center text-[13px] text-navy/60">We hold it for 30 minutes while you pay the advance by UPI.</p>
        </form>
      )}
    </section>
  );
}
