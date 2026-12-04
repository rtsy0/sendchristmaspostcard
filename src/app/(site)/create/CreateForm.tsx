"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { LIMITS, type Lang, type Mode } from "@/core/constants";
import { PHOTO_SIZE_HINT, orientationFor } from "@/core/photo-size";
import type { GalleryDesign } from "@/content/designs";
import { designThumbnail } from "@/content/designs";
import { prepareFromForm } from "./actions";
import {
  addRecipient, blankRecipient, canAddRecipient, recipientCountMessage, recipientFieldName, removeRecipient, updateRecipient, type RecipientDraft, type RecipientField,
} from "./recipients";
import styles from "./order.module.css";

type Choice = { id: string; name: string };
type Props = {
  designs: GalleryDesign[];
  frames: Choice[];
  countries: Choice[];
  languages: Choice[];
  design: string;
  language: Lang;
  liveEnabled: boolean;
  testEnabled: boolean;
  idempotencyKey: string;
};

const addressFields = [
  ["name", "Recipient name", "name", 80], ["line1", "Address line 1", "address-line1", 100],
  ["line2", "Address line 2", "address-line2", 100], ["city", "City", "address-level2", 60],
  ["state", "State or region", "address-level1", 60], ["postalCode", "Postal or ZIP code", "postal-code", 20],
] as const;

type RecipientProps = {
  index: number; countries: Choice[]; values: RecipientDraft["values"]; removable: boolean;
  onChange: (field: RecipientField, value: string) => void; onRemove: () => void;
};

function RecipientFields({ index, countries, values, removable, onChange, onRemove }: RecipientProps) {
  const name = (field: RecipientField) => recipientFieldName(index, field);
  return (
    <fieldset className={styles.recipient} data-recipient={index + 1}>
      <legend>Recipient {index + 1}</legend>
      <div className={styles.fields}>
        {addressFields.map(([key, label, completion, maxLength]) => (
          <label key={key} htmlFor={name(key)}>
            {label}
            <input id={name(key)} name={name(key)} maxLength={maxLength} autoComplete={`section-recipient-${index + 1} shipping ${completion}`}
              value={values[key]} onChange={(event) => onChange(key, event.target.value)}
              required={index === 0 && (key === "name" || key === "line1" || key === "city")} />
          </label>
        ))}
        <label htmlFor={name("country")}>
          Country
          <select id={name("country")} name={name("country")} autoComplete={`section-recipient-${index + 1} shipping country`} required={index === 0}
            value={values.country} onChange={(event) => onChange("country", event.target.value)}>
            <option value="">Select a country</option>
            {countries.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label htmlFor={name("message")}>
          Personal message override (optional)
          <textarea id={name("message")} name={name("message")} maxLength={LIMITS.maxMessageChars} rows={2}
            value={values.message} onChange={(event) => onChange("message", event.target.value)} />
        </label>
      </div>
      {removable && <button type="button" className={styles.secondary} onClick={onRemove} aria-label={`Remove recipient ${index + 1}`}>Remove</button>}
    </fieldset>
  );
}

export function CreateForm({ designs, frames, countries, languages, design, language, liveEnabled, testEnabled, idempotencyKey }: Props) {
  const permalink = `/create?${new URLSearchParams({ design, lang: language })}`;
  const [state, action, pending] = useActionState(prepareFromForm, {}, permalink);
  const [message, setMessage] = useState("");
  const [from, setFrom] = useState("");
  const [font, setFont] = useState("handwritten");
  const [orientation, setOrientation] = useState("landscape");
  const orientationChosen = useRef(false);
  const [fit, setFit] = useState<{ fits: boolean; lines: number; maxLines: number } | null>(null);
  const [mode, setMode] = useState<Mode>(testEnabled ? "test" : "live");
  const [upload, setUpload] = useState<{ id?: string; busy?: boolean; note?: string }>({});
  const uploadController = useRef<AbortController | null>(null);
  const [recipients, setRecipients] = useState<RecipientDraft[]>(() => [blankRecipient()]);
  const [recipientNote, setRecipientNote] = useState("");
  const recipientsRef = useRef<HTMLDivElement>(null);
  const focusRecipient = useRef<number | null>(null);

  useEffect(() => {
    if (focusRecipient.current === null) return;
    const block = recipientsRef.current?.querySelector<HTMLElement>(`[data-recipient="${focusRecipient.current + 1}"] input`);
    focusRecipient.current = null;
    block?.focus();
  }, [recipients]);

  function addAnotherRecipient() {
    if (!canAddRecipient(recipients)) return;
    focusRecipient.current = recipients.length;
    setRecipientNote(recipientCountMessage(recipients.length + 1));
    setRecipients(addRecipient(recipients));
  }

  function removeRecipientAt(index: number) {
    focusRecipient.current = index - 1;
    setRecipientNote(`Recipient ${index + 1} removed. ${recipientCountMessage(recipients.length - 1)}`);
    setRecipients(removeRecipient(recipients, index));
  }

  useEffect(() => {
    if (!message) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/create/measure", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: request.signal,
          body: JSON.stringify({ message, from, font, orientation }),
        });
        if (response.ok) {
          const result = await response.json();
          if (!request.signal.aborted) setFit(result);
        }
      } catch { /* The full order still checks the message geometry at preparation. */ }
    }, 350);
    return () => { clearTimeout(timer); request.abort(); };
  }, [message, from, font, orientation]);

  function changeMode(value: Mode) {
    uploadController.current?.abort();
    setUpload({});
    setMode(value);
  }

  async function uploadPhoto(file: File | undefined) {
    uploadController.current?.abort();
    if (!file) { setUpload({}); return; }
    if (file.size > LIMITS.maxUploadBytes) { setUpload({ note: "This photo exceeds 15 MB." }); return; }
    const controller = new AbortController();
    uploadController.current = controller;
    const form = new FormData();
    form.set("file", file);
    form.set("mode", mode);
    setUpload({ busy: true, note: "Uploading photo…" });
    try {
      const response = await fetch("/api/v1/uploads", { method: "POST", body: form, signal: controller.signal });
      const result = await response.json();
      if (!response.ok || typeof result.uploadId !== "string") throw new Error("Photo upload failed");
      if (controller.signal.aborted) return;
      // Until the visitor picks an orientation, follow the photo's shape so filling the card crops as little as possible.
      const shape = orientationChosen.current ? undefined : orientationFor(result);
      const turn = shape && shape !== orientation ? shape : undefined;
      if (turn) { setFit(null); setOrientation(turn); }
      setUpload({ id: result.uploadId, note: turn ? `Photo ready. Orientation set to ${turn} to match it.` : "Photo ready." });
    } catch {
      if (!controller.signal.aborted) setUpload({ note: "Photo upload failed. Try another image or submit the form to retry." });
    }
  }

  return (
    <form action={action} className={styles.flow}>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="photoUploadId" value={upload.id ?? ""} />
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      {testEnabled ? (
        <fieldset className={styles.panel}>
          <legend>Order mode</legend>
          <div className={styles.inline}>
            <label htmlFor="mode-test"><input id="mode-test" type="radio" name="mode" value="test" checked={mode === "test"} onChange={() => changeMode("test")} /> Test mode</label>
            {liveEnabled && <label htmlFor="mode-live"><input id="mode-live" type="radio" name="mode" value="live" checked={mode === "live"} onChange={() => changeMode("live")} /> Live mode</label>}
          </div>
          {mode === "test" && <p className={styles.hint}>Test cards use Stripe’s sandbox. No postcard is printed or mailed.</p>}
        </fieldset>
      ) : <input type="hidden" name="mode" value="live" />}
      <fieldset className={`${styles.panel} ${styles.front}`}>
        <legend>Card front</legend>
        <div className={styles.inline}>
          <label htmlFor="front-design"><input id="front-design" type="radio" name="frontType" value="design" defaultChecked /> Choose a design</label>
          <label htmlFor="front-photo"><input id="front-photo" type="radio" name="frontType" value="photo" /> Use my photo</label>
        </div>
        <div className={`${styles.picker} ${styles.designOnly}`}>
          {designs.map(({ id, name }) => (
            <label key={id} htmlFor={`design-${id}`} className={styles.design}>
              <input id={`design-${id}`} type="radio" name="designId" value={id} defaultChecked={id === design} />
              <Image src={designThumbnail(id, language)} alt="" width={720} height={510} sizes="(max-width: 600px) 40vw, 170px" />
              <span>{name}</span>
            </label>
          ))}
        </div>
        {/* The design and photo controls show for the chosen front type through CSS, so the form also works without JavaScript. */}
        <div className={styles.fields}>
          <div className={`${styles.field} ${styles.photoOnly}`}>
            <label htmlFor="photo">Upload a photo<input id="photo" name={upload.id ? undefined : "photo"} type="file" accept="image/jpeg,image/png,image/webp,image/heic,.heic" aria-describedby="photo-size" onChange={(event) => void uploadPhoto(event.target.files?.[0])} /></label>
            <small id="photo-size" className={styles.hint}>{PHOTO_SIZE_HINT}</small>
          </div>
          <label htmlFor="frameDesignId" className={styles.photoOnly}>Photo frame<select id="frameDesignId" name="frameDesignId" defaultValue=""><option value="">No frame</option>{frames.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label htmlFor="photoFit" className={`${styles.photoOnly} ${styles.unframed}`}>Photo fit<select id="photoFit" name="photoFit" defaultValue="cover"><option value="cover">Fill the card</option><option value="full">Fit entire photo</option></select></label>
          <label htmlFor="greetingLang" className={styles.designOnly}>Greeting language<select id="greetingLang" name="greetingLang" defaultValue={language}>{languages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label htmlFor="orientation">Orientation<select id="orientation" name="orientation" value={orientation} onChange={(event) => { orientationChosen.current = true; setFit(null); setOrientation(event.target.value); }}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
          <div className={`${styles.field} ${styles.photoOnly} ${styles.caption}`}>
            <label htmlFor="photoGreeting" className={styles.check}><input id="photoGreeting" name="photoGreeting" type="checkbox" /> Add a greeting caption</label>
            <label htmlFor="photoGreetingLang">Caption language<select id="photoGreetingLang" name="photoGreetingLang" defaultValue={language}>{languages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
          </div>
        </div>
        {upload.note && <p className={styles.hint} role="status">{upload.note}</p>}
      </fieldset>
      <fieldset className={styles.panel}>
        <legend>Card message</legend>
        <label htmlFor="message">Message<textarea id="message" name="message" rows={5} required maxLength={LIMITS.maxMessageChars}
          value={message} onChange={(event) => { setFit(null); setMessage(event.target.value); }} aria-describedby="message-count" /></label>
        <small id="message-count" className={styles.hint} aria-live="polite">{message.length} / {LIMITS.maxMessageChars} characters.
          {fit ? ` ${fit.lines} / ${fit.maxLines} lines in the selected layout${fit.fits ? "." : ". Shorten the message to fit."}` : " Fit is checked when you prepare the card."}
        </small>
        <div className={styles.fields}>
          <label htmlFor="from">From (optional)<input id="from" name="from" maxLength={LIMITS.maxFromChars} value={from} onChange={(event) => { setFit(null); setFrom(event.target.value); }} /></label>
          <label htmlFor="font">Message font<select id="font" name="font" value={font} onChange={(event) => { setFit(null); setFont(event.target.value); }}><option value="handwritten">Handwritten</option><option value="script">Script</option><option value="serif">Serif</option><option value="print">Print</option></select></label>
        </div>
      </fieldset>
      <fieldset className={styles.panel}>
        <legend>Postal addresses</legend>
        <div ref={recipientsRef}>
          {recipients.map((recipient, index) => (
            <RecipientFields key={recipient.key} index={index} countries={countries} values={recipient.values} removable={index > 0}
              onChange={(field, value) => setRecipients((list) => updateRecipient(list, index, field, value))} onRemove={() => removeRecipientAt(index)} />
          ))}
        </div>
        {canAddRecipient(recipients) && <button type="button" className={styles.secondary} onClick={addAnotherRecipient}>Add another recipient</button>}
        <p className={styles.hint} role="status" aria-live="polite">{recipientNote || recipientCountMessage(recipients.length)}</p>
      </fieldset>
      <fieldset className={styles.panel}>
        <legend>Checkout details</legend>
        <div className={styles.fields}>
          <label htmlFor="buyerEmail">Email (optional)<input id="buyerEmail" name="buyerEmail" type="email" autoComplete="email" maxLength={254} aria-describedby="buyerEmail-hint" /></label>
        </div>
        <p id="buyerEmail-hint" className={styles.hint}>Stripe asks for an email for your receipt when you pay. Enter it here and it is filled in for you.</p>
      </fieldset>
      <button className={styles.primary} type="submit" disabled={pending || upload.busy}>{pending ? "Preparing previews…" : "Prepare previews"}</button>
    </form>
  );
}
