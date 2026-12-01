"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { submitMemberForm, type MemberFormState } from "@/app/actions/member-form";
import { DateInput } from "@/components/admin/controls/date-time";
import { site } from "@/content/site";
import { Icon } from "@/components/icons";
import { MEMBER_FORM_FIELDS, parseMemberForm, type MemberFormField } from "@/lib/member-form";
import { todayWib } from "@/lib/people";
import { cn } from "@/lib/utils";

/*
 * Formulir pendaftaran jemaat publik (/daftar-jemaat), dibuka dari QR code. Dicek di
 * browser dengan aturan yang sama dengan server, jadi kesalahan langsung
 * terlihat tanpa menunggu kiriman.
 */

const INPUT =
  "w-full rounded-2xl border border-ink/12 bg-white px-4 py-3.5 text-base text-ink outline-none transition placeholder:text-ink-soft/45 hover:border-ink/25 focus:border-navy-700 focus:ring-4 focus:ring-navy-700/10 aria-invalid:border-red-600 aria-invalid:focus:ring-red-600/10";
const DATE_TRIGGER = "rounded-2xl! py-3.5! text-base! aria-invalid:border-red-600";

const MARITAL = [
  { value: "single", label: "Single" },
  { value: "menikah", label: "Menikah" },
] as const;

type Errors = Partial<Record<MemberFormField, string>>;

/** ID unik per isian (seperti nomor respons Google Form). */
function newResponseId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function Field({
  id,
  label,
  error,
  optional,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 flex items-baseline justify-between gap-3 text-[15px] font-semibold text-ink">
        {label}
        {optional && <span className="text-xs font-medium text-ink-soft/70">opsional</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

const invalid = (errors: Errors, field: MemberFormField) =>
  errors[field] ? { "aria-invalid": true as const, "aria-describedby": `f-${field}-error` } : {};

export function MemberForm() {
  const [state, action, pending] = useActionState<MemberFormState, FormData>(submitMemberForm, { status: "idle" });
  const [errors, setErrors] = useState<Errors>({});
  const [marital, setMarital] = useState("");
  const [dismissed, setDismissed] = useState<MemberFormState | null>(null);
  const [round, setRound] = useState(0);
  const [responseId, setResponseId] = useState("");
  const form = useRef<HTMLFormElement>(null);

  // Setiap kali formulir dibuka (atau "Isi untuk keluarga lain") = isian baru dengan ID baru.
  useEffect(() => setResponseId(newResponseId()), [round]);
  const today = todayWib();

  // Kesalahan dari server (jarang: aturan di browser sama) ditampilkan di kolomnya.
  useEffect(() => {
    if (state.status === "error" && state.fieldErrors) setErrors(state.fieldErrors);
  }, [state]);

  const focusFirst = (found: Errors) => {
    const first = MEMBER_FORM_FIELDS.find((field) => found[field]);
    if (!first) return;
    const target = form.current?.querySelector<HTMLElement>(`#f-${first}`);
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.focus({ preventScroll: true });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = parseMemberForm((key) => data.get(key), todayWib());
    if (!parsed.ok) {
      setErrors(parsed.fieldErrors);
      focusFirst(parsed.fieldErrors);
      return;
    }
    setErrors({});
    startTransition(() => action(data));
  };

  // Kolom yang diubah tidak lagi ditandai salah.
  const onInput = (event: FormEvent<HTMLFormElement>) => {
    const name = (event.target as HTMLInputElement).name as MemberFormField;
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
  };

  if (state.status === "success" && state !== dismissed) {
    return (
      <div className="mt-8 rounded-[1.75rem] bg-white px-6 py-10 text-center shadow-soft">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-navy-700 text-sun-400">
          <Icon.check className="h-8 w-8" />
        </span>
        <h2 className="font-display mt-5 text-2xl font-bold text-ink">Terima kasih{state.name ? `, ${state.name}` : ""}!</h2>
        <p className="mt-2 text-ink-soft">Pendaftaranmu sudah kami terima.</p>
        {state.number && <p className="tabular mt-1 text-xs text-ink-soft/70">No. {state.number}</p>}
        <div className="mt-8 grid gap-2">
          <button
            type="button"
            onClick={() => {
              setDismissed(state);
              setRound((n) => n + 1);
              setMarital("");
              window.scrollTo({ top: 0 });
            }}
            className="btn btn-navy h-13 w-full text-base"
          >
            Isi untuk keluarga lain
          </button>
          <Link href={site.url} className="inline-flex h-12 items-center justify-center rounded-full text-[15px] font-semibold text-navy-700">
            Ke situs ENKG
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form key={round} ref={form} noValidate onSubmit={onSubmit} onInput={onInput} className="mt-8 space-y-6">
      {/* Honeypot: tidak terlihat dan tidak bisa difokus, hanya bot yang mengisi. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <input type="hidden" name="response_id" value={responseId} />

      <Field id="f-full_name" label="Nama lengkap" error={errors.full_name}>
        <input
          id="f-full_name"
          name="full_name"
          autoComplete="name"
          autoCapitalize="words"
          maxLength={160}
          className={INPUT}
          {...invalid(errors, "full_name")}
        />
      </Field>

      <Field id="f-birth_date" label="Tanggal lahir" error={errors.birth_date}>
        <DateInput
          id="f-birth_date"
          name="birth_date"
          max={today}
          startView="year"
          openYear={Number(today.slice(0, 4)) - 30}
          placeholder="Pilih tanggal"
          aria-label="Tanggal lahir"
          triggerClassName={DATE_TRIGGER}
          {...invalid(errors, "birth_date")}
        />
      </Field>

      <Field id="f-address" label="Tempat tinggal" error={errors.address}>
        <input
          id="f-address"
          name="address"
          autoComplete="street-address"
          placeholder="Mis. Jl. Boulevard Raya, Kelapa Gading"
          maxLength={400}
          className={INPUT}
          {...invalid(errors, "address")}
        />
      </Field>

      <Field id="f-phone" label="Nomor HP (WhatsApp)" error={errors.phone}>
        <input
          id="f-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0812 3456 7890"
          maxLength={40}
          className={INPUT}
          {...invalid(errors, "phone")}
        />
      </Field>

      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold text-ink">Status</legend>
        <div className="grid grid-cols-2 gap-2">
          {MARITAL.map((option, index) => (
            <label
              key={option.value}
              className={cn(
                "flex h-14 cursor-pointer items-center justify-center rounded-2xl border bg-white text-base font-semibold text-ink transition select-none",
                "has-checked:border-navy-700 has-checked:bg-navy-700 has-checked:text-cream-50 has-focus-visible:ring-4 has-focus-visible:ring-navy-700/15",
                errors.marital_status ? "border-red-600" : "border-ink/12 hover:border-ink/25",
              )}
            >
              <input
                id={index === 0 ? "f-marital_status" : undefined}
                type="radio"
                name="marital_status"
                value={option.value}
                checked={marital === option.value}
                onChange={() => setMarital(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
        {errors.marital_status && <p className="mt-2 text-sm font-medium text-red-700">{errors.marital_status}</p>}
      </fieldset>

      {marital === "menikah" && (
        <div role="group" aria-labelledby="f-pasangan" className="animate-fade space-y-5 rounded-[1.5rem] bg-cream-100 p-4 sm:p-5">
          <h2 id="f-pasangan" className="font-display text-lg font-bold text-ink">
            Pasangan
          </h2>

          <Field id="f-spouse_name" label="Nama lengkap pasangan" error={errors.spouse_name}>
            <input
              id="f-spouse_name"
              name="spouse_name"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={160}
              className={INPUT}
              {...invalid(errors, "spouse_name")}
            />
          </Field>

          <Field id="f-spouse_birth_date" label="Tanggal lahir pasangan" error={errors.spouse_birth_date}>
            <DateInput
              id="f-spouse_birth_date"
              name="spouse_birth_date"
              max={today}
              startView="year"
              openYear={Number(today.slice(0, 4)) - 30}
              placeholder="Pilih tanggal"
              aria-label="Tanggal lahir pasangan"
              triggerClassName={DATE_TRIGGER}
              {...invalid(errors, "spouse_birth_date")}
            />
          </Field>

          <Field id="f-spouse_phone" label="Nomor HP pasangan" error={errors.spouse_phone} optional>
            <input
              id="f-spouse_phone"
              name="spouse_phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="0812 3456 7890"
              maxLength={40}
              className={INPUT}
              {...invalid(errors, "spouse_phone")}
            />
          </Field>

          <Field id="f-married_on" label="Tanggal pernikahan" error={errors.married_on}>
            <DateInput
              id="f-married_on"
              name="married_on"
              max={today}
              startView="year"
              placeholder="Pilih tanggal"
              aria-label="Tanggal pernikahan"
              triggerClassName={DATE_TRIGGER}
              {...invalid(errors, "married_on")}
            />
          </Field>
        </div>
      )}

      <div className="pt-2">
        {state.status === "error" && state.message && state !== dismissed && !Object.keys(errors).length && (
          <p role="alert" className="mb-3 flex items-start gap-2 text-sm font-medium text-red-700">
            <Icon.alert className="mt-0.5 h-4 w-4 shrink-0" />
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn btn-navy h-14 w-full text-base">
          {pending ? "Mengirim…" : "Kirim"}
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-soft">
          <Icon.lock className="h-3.5 w-3.5" />
          Hanya dilihat pengurus ENKG.
        </p>
      </div>
    </form>
  );
}
