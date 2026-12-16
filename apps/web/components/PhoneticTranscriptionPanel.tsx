"use client";

import { useState, type FormEvent } from "react";
import { transcribeTamil, type Locale, type PhoneticDialect, type RecordPreferences } from "../lib/api";
import styles from "./PhoneticTranscriptionPanel.module.css";

export const phoneticModule = {
  module_id: "phonetic-transcription",
  capability: "phonetic-transcription",
  sort_order: 45,
} as const;

const translations = {
  en: {
    title: "Thamizhi IPATrans",
    description: "Convert Tamil text to the International Phonetic Alphabet (IPA) in Jaffna Sri Lankan or Indian Tamil.",
    input: "Tamil text",
    example: "Enter Tamil text, for example அகல்.",
    publication: "Research publication",
    paperLink: "Read research paper",
    repositoryLink: "View GitHub repository",
    dialect: "Dialect",
    jaffna: "Jaffna Sri Lankan Tamil",
    indian: "Indian Tamil",
    submit: "Convert to IPA",
    pending: "Converting…",
    output: "IPA transcription",
    error: "Could not transcribe the text. Please try again.",
  },
  "ta-LK": {
    title: "தமிழி IPATrans",
    description: "தமிழ் உரையை யாழ்ப்பாணத் தமிழ் அல்லது இந்தியத் தமிழ் ஒலிப்பின்படி அனைத்துலக ஒலிப்பியல் அரிச்சுவடிக்கு (IPA) மாற்றுங்கள்.",
    input: "தமிழ் உரை",
    example: "தமிழ் உரையை உள்ளிடுங்கள். எ.கா. அகல்.",
    publication: "ஆய்வு வெளியீடு",
    paperLink: "ஆய்வுக் கட்டுரையைப் படிக்கவும்",
    repositoryLink: "GitHub களஞ்சியத்தைப் பார்க்கவும்",
    dialect: "வட்டாரம்",
    jaffna: "யாழ்ப்பாணத் தமிழ்",
    indian: "இந்தியத் தமிழ்",
    submit: "IPA ஆக மாற்று",
    pending: "மாற்றப்படுகிறது…",
    output: "IPA ஒலிப்பியல் எழுத்தாக்கம்",
    error: "உரையை மாற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
  },
};

export function PhoneticTranscriptionPanel({ locale, enabled, preferences }: { locale: Locale; enabled: boolean; preferences: RecordPreferences }) {
  const copy = translations[locale];
  const [text, setText] = useState("");
  const [dialect, setDialect] = useState<PhoneticDialect>("Jaffna Sri Lankan");
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || busy || !text.trim()) return;

    setBusy(true);
    setFailed(false);
    setResult(null);
    try {
      const response = await transcribeTamil(text, dialect, enabled, preferences);
      setResult(response.ipa);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="phonetic-transcription-heading">
      <header className={styles.header}>
        <h2 id="phonetic-transcription-heading">{copy.title}</h2>
        <p>{copy.description}</p>
      </header>

      <form className={styles.form} aria-busy={busy} onSubmit={submit}>
        <label className={styles.field}>
          {copy.input}
          <textarea
            lang="ta"
            placeholder={copy.example}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={5000}
            rows={7}
            required
            disabled={!enabled || busy}
          />
        </label>
        <label className={styles.field}>
          {copy.dialect}
          <select
            value={dialect}
            disabled={!enabled || busy}
            onChange={(event) => setDialect(event.target.value === "Indian" ? "Indian" : "Jaffna Sri Lankan")}
          >
            <option value="Jaffna Sri Lankan">{copy.jaffna}</option>
            <option value="Indian">{copy.indian}</option>
          </select>
        </label>
        <button className={`primary-button ${styles.submit}`} type="submit" disabled={!enabled || busy || !text.trim()}>
          {busy ? copy.pending : copy.submit}
        </button>
        {failed && <p role="alert">{copy.error}</p>}
        {result !== null && (
          <label className={styles.field}>
            {copy.output}
            <textarea value={result} readOnly rows={5} />
          </label>
        )}
      </form>

      <aside className={styles.publication} aria-labelledby="phonetic-research-heading">
        <p className={styles.publicationLabel}>{copy.publication}</p>
        <h3 id="phonetic-research-heading" lang="en">Bridging Dialectal Variation: A Phonetic Transcription Tool for Tamil</h3>
        <p lang="en">Ahrane Mahaganapathy, Sumirtha Karunakaran, Kavitha Navakulan, and Kengatharaiyer Sarveswaran</p>
        <p lang="en">Proceedings of VarDial 2026</p>
        <div className={styles.links}>
          <a href="https://aclanthology.org/2026.vardial-1.19/" target="_blank" rel="noreferrer">{copy.paperLink}</a>
          <a href="https://github.com/LTG-UoJ/ThamizhiIPATrans" target="_blank" rel="noreferrer">{copy.repositoryLink}</a>
        </div>
      </aside>
    </section>
  );
}
