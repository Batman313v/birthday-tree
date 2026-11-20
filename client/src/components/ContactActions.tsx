import { useEffect, useRef, useState } from "react";
import { Phone, MessageCircle, Mail, Navigation, Contact, CalendarPlus, Download, Link2, ChevronDown } from "lucide-react";
import type { Person } from "../api/types";
import { mailtoUrl, telUrl, whatsappUrl } from "../lib/phone";
import { mapsNavigateUrl } from "../lib/maps";
import { downloadVcard } from "../lib/vcard";
import { api } from "../api/client";
import { useMenuAlign } from "../lib/useMenuAlign";
import { useToast } from "./Toast";

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onOutside]);
  return ref;
}

export function ContactActions({ person, token }: { person: Person; token: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useClickOutside(() => setMenuOpen(false));
  const { btnRef, align, open: openMenu } = useMenuAlign(256); // w-64
  const { toast } = useToast();

  const wa = whatsappUrl(person.phone, `Happy Birthday, ${person.name}! 🎂`);
  const mail = mailtoUrl(
    person.email,
    `Happy Birthday, ${person.name}!`,
    `Wishing you a wonderful birthday, ${person.name.split(" ")[0]}!`,
  );
  const tel = telUrl(person.phone);
  const nav = mapsNavigateUrl(person.address);

  const copy = async (label: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast("success", `${label} copied to clipboard`);
    } catch {
      toast("error", "Could not copy to clipboard");
    }
  };

  const button =
    "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-bold text-ink-soft transition hover:border-primary/40 hover:text-primary-deep sm:flex-none";

  return (
    <div className="flex flex-wrap gap-2">
      {tel && (
        <a href={tel} className={button}>
          <Phone size={17} />
          Call
        </a>
      )}
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className={button}>
          <MessageCircle size={17} />
          WhatsApp
        </a>
      )}
      {mail && (
        <a href={mail} className={button}>
          <Mail size={17} />
          Email
        </a>
      )}
      {nav && (
        <a href={nav} target="_blank" rel="noopener noreferrer" className={button}>
          <Navigation size={17} />
          Navigate
        </a>
      )}
      <button className={button} onClick={() => downloadVcard(person)}>
        <Contact size={17} />
        Add to contacts
      </button>
      <div className="relative" ref={menuRef}>
        <button
          ref={btnRef}
          className={button}
          onClick={() => {
            if (!menuOpen) openMenu();
            setMenuOpen((o) => !o);
          }}
          aria-expanded={menuOpen}
        >
          <CalendarPlus size={17} />
          Calendar
          <ChevronDown size={14} className="opacity-60" />
        </button>
        {menuOpen && (
          <div
            className={`absolute ${align === "left" ? "left-0" : "right-0"} z-20 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-xl`}
          >
            <button
              className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-cream"
              onClick={async () => {
                window.open(api.icsPersonUrl(token, person.id), "_blank");
                setMenuOpen(false);
              }}
            >
              <Download size={16} className="shrink-0" />
              <span className="truncate">Download {person.name.split(" ")[0]}'s birthdays</span>
            </button>
            <button
              className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-cream"
              onClick={() => {
                void copy("Subscription link", api.icsPersonUrl(token, person.id));
                setMenuOpen(false);
              }}
            >
              <Link2 size={16} className="shrink-0" />
              Copy subscription link
            </button>
            <button
              className="flex w-full items-center gap-2.5 border-t border-line-soft px-4 py-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-cream"
              onClick={() => {
                void copy("All-family subscription link", api.icsAllUrl(token));
                setMenuOpen(false);
              }}
            >
              <Link2 size={16} className="shrink-0" />
              Copy all-family link
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
