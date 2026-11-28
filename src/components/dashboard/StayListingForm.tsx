"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldSet, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { api, ApiError } from "@/lib/client-api";
import type { StayListingInput } from "@/lib/validation/listing";
import type { RegionOption } from "@/lib/taxonomy";

type RoomTypeS = {
  name: string; bedType: string; maxOccupancy: string; pricePerNight: string; roomsTotal: string; extraBedPrice: string; sizeSqft: string; amenities: string;
};
type S = {
  title: string; description: string; regionSlug: string; advanceType: "percent" | "flat"; advanceValue: string;
  minNoticeHours: string; meetingPoint: string; cancellationPolicy: string; safetyNotes: string; inclusions: string; exclusions: string;
  starRating: string; checkInTime: string; checkOutTime: string; minNights: string; mealPlan: "none" | "breakfast" | "breakfast_dinner" | "all_meals";
  extraPersonCharge: string; petFriendly: boolean; parkingAvailable: boolean; amenities: string;
  roomTypes: RoomTypeS[];
};

const n = (v: string): number | null => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));
const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const emptyRoomType: RoomTypeS = { name: "", bedType: "", maxOccupancy: "2", pricePerNight: "", roomsTotal: "1", extraBedPrice: "", sizeSqft: "", amenities: "" };

function initialState(regionDefault: string, from?: StayListingInput): S {
  const base: S = {
    title: "", description: "", regionSlug: regionDefault, advanceType: "percent", advanceValue: "30", minNoticeHours: "2",
    meetingPoint: "", safetyNotes: "", inclusions: "", exclusions: "",
    cancellationPolicy: "Free cancellation up to 48 hours before check-in. After that the advance is not refunded.",
    starRating: "", checkInTime: "12:00", checkOutTime: "11:00", minNights: "1", mealPlan: "none",
    extraPersonCharge: "", petFriendly: false, parkingAvailable: false, amenities: "",
    roomTypes: [{ ...emptyRoomType }],
  };
  if (!from) return base;
  return {
    ...base,
    title: from.title, description: from.description, regionSlug: from.regionSlug, advanceType: from.advanceType,
    advanceValue: s(from.advanceValue), minNoticeHours: s(from.minNoticeHours), meetingPoint: from.meetingPoint ?? "",
    cancellationPolicy: from.cancellationPolicy, safetyNotes: from.safetyNotes ?? "", inclusions: from.inclusions.join("\n"), exclusions: from.exclusions.join("\n"),
    starRating: s(from.starRating), checkInTime: from.checkInTime, checkOutTime: from.checkOutTime, minNights: s(from.minNights), mealPlan: from.mealPlan,
    extraPersonCharge: s(from.extraPersonCharge), petFriendly: from.petFriendly, parkingAvailable: from.parkingAvailable, amenities: from.amenities.join("\n"),
    roomTypes: from.roomTypes.length
      ? from.roomTypes.map((r) => ({
          name: r.name, bedType: r.bedType ?? "", maxOccupancy: s(r.maxOccupancy), pricePerNight: s(r.pricePerNight), roomsTotal: s(r.roomsTotal),
          extraBedPrice: s(r.extraBedPrice), sizeSqft: s(r.sizeSqft), amenities: r.amenities.join("\n"),
        }))
      : [{ ...emptyRoomType }],
  };
}

function toPayload(f: S, categorySlug: string) {
  const roomTypes = f.roomTypes.map((r) => ({
    name: r.name.trim(), bedType: r.bedType.trim() || undefined, maxOccupancy: n(r.maxOccupancy), pricePerNight: n(r.pricePerNight),
    roomsTotal: n(r.roomsTotal), extraBedPrice: n(r.extraBedPrice), sizeSqft: n(r.sizeSqft), amenities: lines(r.amenities),
  }));
  const prices = roomTypes.map((r) => r.pricePerNight).filter((p): p is number => p !== null);
  return {
    kind: "stay" as const, categorySlug, title: f.title.trim(), description: f.description.trim(), regionSlug: f.regionSlug,
    // "From" price shown on cards/search — the lowest room rate, not operator-entered.
    unitPrice: prices.length ? Math.min(...prices) : null,
    advanceType: f.advanceType, advanceValue: n(f.advanceValue), minNoticeHours: n(f.minNoticeHours) ?? 0,
    meetingPoint: f.meetingPoint.trim(), cancellationPolicy: f.cancellationPolicy.trim(), safetyNotes: f.safetyNotes.trim(),
    inclusions: lines(f.inclusions), exclusions: lines(f.exclusions),
    starRating: n(f.starRating), checkInTime: f.checkInTime, checkOutTime: f.checkOutTime, minNights: n(f.minNights) ?? 1,
    mealPlan: f.mealPlan, extraPersonCharge: n(f.extraPersonCharge), petFriendly: f.petFriendly, parkingAvailable: f.parkingAvailable,
    amenities: lines(f.amenities), roomTypes,
  };
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <FieldSet title={title} hint={hint}>{children}</FieldSet>;
}

export function StayListingForm({
  mode, listingId, initial, categorySlug, regions,
}: { mode: "create" | "edit"; listingId?: number; initial?: StayListingInput; categorySlug: "homestay" | "hotel"; regions: RegionOption[] }) {
  const router = useRouter();
  const [f, setF] = useState<S>(() => initialState(regions[0]?.slug ?? "pelling", initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const isHotel = categorySlug === "hotel";

  const set = <K extends keyof S>(k: K, v: S[K]) => { setSaved(false); setF((p) => ({ ...p, [k]: v })); };
  const bind = (k: keyof S) => ({ id: k as string, value: f[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never), "aria-invalid": !!fields[k as string] });
  const err = (k: string) => fields[k];

  const updateRoom = (i: number, patch: Partial<RoomTypeS>) => { setSaved(false); setF((p) => ({ ...p, roomTypes: p.roomTypes.map((x, j) => (j === i ? { ...x, ...patch } : x)) })); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setFields({}); setSaved(false);
    const body = toPayload(f, categorySlug);
    try {
      if (mode === "create") {
        const res = await api<{ id: number }>("/api/operator/listings", { body });
        router.push(`/dashboard/listings/${res.id}?created=1`);
        router.refresh();
      } else {
        await api(`/api/operator/listings/${listingId}`, { method: "PUT", body });
        setSaved(true);
        router.refresh();
      }
    } catch (ex) {
      if (ex instanceof ApiError) { setError(ex.message); setFields(ex.fields ?? {}); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else setError("Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError>{error}</FormError>

      <Section title="The property">
        <Field label="Name" htmlFor="title" error={err("title")} className="sm:col-span-2">
          <Input {...bind("title")} placeholder={isHotel ? "e.g. Hotel Pelling Heights" : "e.g. The Tashi Family Homestay"} required />
        </Field>
        <Field label="Where is it?" htmlFor="regionSlug" error={err("regionSlug")}>
          <Select {...bind("regionSlug")}>{regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}</Select>
        </Field>
        <Field label="Address" htmlFor="meetingPoint" error={err("meetingPoint")}>
          <Input {...bind("meetingPoint")} placeholder="e.g. Upper Pelling, near the helipad" />
        </Field>
        {isHotel && (
          <Field label="Star rating (optional)" htmlFor="starRating" error={err("starRating")}>
            <Select {...bind("starRating")}><option value="">Not rated</option>{[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x} star{x === 1 ? "" : "s"}</option>)}</Select>
          </Field>
        )}
        <Field label="Describe it" htmlFor="description" hint="What it's like, the view, what makes it worth staying." error={err("description")} className="sm:col-span-2">
          <Textarea {...bind("description")} rows={4} required />
        </Field>
        <Field label="Amenities" htmlFor="amenities" hint="One per line." error={err("amenities")} className="sm:col-span-2">
          <Textarea {...bind("amenities")} rows={3} placeholder={"Free Wi-Fi\nHot water\nMountain view\nIn-house kitchen"} />
        </Field>
      </Section>

      <Section title="Stay terms">
        <Field label="Check-in from" htmlFor="checkInTime" error={err("checkInTime")}><Input id="checkInTime" type="time" value={f.checkInTime} onChange={(e) => set("checkInTime", e.target.value)} required /></Field>
        <Field label="Check-out by" htmlFor="checkOutTime" error={err("checkOutTime")}><Input id="checkOutTime" type="time" value={f.checkOutTime} onChange={(e) => set("checkOutTime", e.target.value)} required /></Field>
        <Field label="Minimum nights" htmlFor="minNights" error={err("minNights")}><Input {...bind("minNights")} inputMode="numeric" required /></Field>
        <Field label="Meals" htmlFor="mealPlan">
          <Select {...bind("mealPlan")}>
            <option value="none">Room only</option>
            <option value="breakfast">Breakfast included</option>
            <option value="breakfast_dinner">Breakfast and dinner included</option>
            <option value="all_meals">All meals included</option>
          </Select>
        </Field>
        <Field label="Extra person charge per night (₹, optional)" htmlFor="extraPersonCharge" error={err("extraPersonCharge")}><Input {...bind("extraPersonCharge")} inputMode="numeric" /></Field>
        <div className="flex items-center gap-6 sm:col-span-2">
          <Checkbox label="Pets allowed" checked={f.petFriendly} onChange={(e) => set("petFriendly", e.target.checked)} />
          <Checkbox label="Parking available" checked={f.parkingAvailable} onChange={(e) => set("parkingAvailable", e.target.checked)} />
        </div>
      </Section>

      <Section title="Room types" hint="Add each kind of room you offer, with its own price and how many you have.">
        <div className="space-y-4 sm:col-span-2">
          {f.roomTypes.map((room, i) => (
            <div key={i} className="rounded-xl border border-navy/15 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Room type name" htmlFor={`rt-name-${i}`} error={err(`roomTypes.${i}.name`)}>
                  <Input id={`rt-name-${i}`} value={room.name} onChange={(e) => updateRoom(i, { name: e.target.value })} placeholder="e.g. Deluxe Double" required />
                </Field>
                <Field label="Bed type (optional)" htmlFor={`rt-bed-${i}`}>
                  <Input id={`rt-bed-${i}`} value={room.bedType} onChange={(e) => updateRoom(i, { bedType: e.target.value })} placeholder="e.g. 1 double bed" />
                </Field>
                <Field label="Price per night (₹)" htmlFor={`rt-price-${i}`} error={err(`roomTypes.${i}.pricePerNight`)}>
                  <Input id={`rt-price-${i}`} inputMode="numeric" value={room.pricePerNight} onChange={(e) => updateRoom(i, { pricePerNight: e.target.value })} required />
                </Field>
                <Field label="How many rooms of this type" htmlFor={`rt-total-${i}`} hint="Bookings stop when they're all taken for a night." error={err(`roomTypes.${i}.roomsTotal`)}>
                  <Input id={`rt-total-${i}`} inputMode="numeric" value={room.roomsTotal} onChange={(e) => updateRoom(i, { roomsTotal: e.target.value })} required />
                </Field>
                <Field label="Sleeps up to" htmlFor={`rt-occ-${i}`} error={err(`roomTypes.${i}.maxOccupancy`)}>
                  <Input id={`rt-occ-${i}`} inputMode="numeric" value={room.maxOccupancy} onChange={(e) => updateRoom(i, { maxOccupancy: e.target.value })} required />
                </Field>
                <Field label="Extra bed price per night (₹, optional)" htmlFor={`rt-extra-${i}`}>
                  <Input id={`rt-extra-${i}`} inputMode="numeric" value={room.extraBedPrice} onChange={(e) => updateRoom(i, { extraBedPrice: e.target.value })} />
                </Field>
                <Field label="Room size in sq ft (optional)" htmlFor={`rt-size-${i}`}>
                  <Input id={`rt-size-${i}`} inputMode="numeric" value={room.sizeSqft} onChange={(e) => updateRoom(i, { sizeSqft: e.target.value })} />
                </Field>
              </div>
              <Field label="Room amenities (optional)" htmlFor={`rt-amen-${i}`} hint="One per line." className="mt-4">
                <Textarea id={`rt-amen-${i}`} rows={2} value={room.amenities} onChange={(e) => updateRoom(i, { amenities: e.target.value })} placeholder={"Attached bathroom\nBalcony with a view"} />
              </Field>
              {f.roomTypes.length > 1 && (
                <button type="button" onClick={() => { setSaved(false); setF((p) => ({ ...p, roomTypes: p.roomTypes.filter((_, j) => j !== i) })); }}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-red-700 hover:underline"><X className="h-4 w-4" aria-hidden /> Remove this room type</button>
              )}
            </div>
          ))}
          {fields.roomTypes && <p role="alert" className="text-[13px] font-medium text-red-700">{fields.roomTypes}</p>}
          <Button type="button" variant="outline" size="sm" onClick={() => { setSaved(false); setF((p) => ({ ...p, roomTypes: [...p.roomTypes, { ...emptyRoomType }] })); }}>
            <Plus className="h-4 w-4" aria-hidden /> Add another room type
          </Button>
        </div>
      </Section>

      <Section title="Advance" hint="Customers pay the advance to your UPI to hold their booking. The rest is paid in person.">
        <Field label="Ask for the advance as" htmlFor="advanceType">
          <Select {...bind("advanceType")}><option value="percent">A percentage of the total</option><option value="flat">A fixed amount</option></Select>
        </Field>
        <Field label={f.advanceType === "percent" ? "Advance (%)" : "Advance (₹)"} htmlFor="advanceValue" error={err("advanceValue")}>
          <Input {...bind("advanceValue")} inputMode="numeric" required />
        </Field>
        <Field label="Notice you need for same-day bookings" htmlFor="minNoticeHours" error={err("minNoticeHours")}>
          <Select {...bind("minNoticeHours")}>{[0, 1, 2, 4, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 0 ? "None" : `${h} ${h === 1 ? "hour" : "hours"}`}</option>)}</Select>
        </Field>
      </Section>

      <Section title="Policies">
        <Field label="Cancellation and refunds" htmlFor="cancellationPolicy" hint="Customers see this before paying." error={err("cancellationPolicy")} className="sm:col-span-2">
          <Textarea {...bind("cancellationPolicy")} rows={3} required />
        </Field>
        <Field label="Safety notes (optional)" htmlFor="safetyNotes" error={err("safetyNotes")} className="sm:col-span-2"><Textarea {...bind("safetyNotes")} rows={3} /></Field>
      </Section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : mode === "create" ? "Save as draft" : "Save changes"}</Button>
        {saved && <p role="status" className="text-sm font-medium text-green-600">Saved.</p>}
      </div>
    </form>
  );
}
