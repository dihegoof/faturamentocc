import { useRef, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { emailChip, isEmail, type RecipientChip } from "@/lib/recipients";
import type { EmailMember } from "@/lib/email-groups-api";
import { cn } from "@/lib/utils";
import { msg } from "@/lib/messages";


type Props = {
  value: RecipientChip[];
  onChange: (next: RecipientChip[]) => void;
  members?: EmailMember[];
  placeholder?: string;
};

/** Campo Para/Cc estilo Outlook: grupos e e-mails viram etiquetas com X. */
export function RecipientField({ value, onChange, members = [], placeholder }: Props) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    const parts = text.split(/[;,\s]+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const novos = parts.filter(isEmail).map(emailChip);
    const semRepetir = novos.filter((c) => !value.some((v) => v.key === c.key));
    if (semRepetir.length) onChange([...value, ...semRepetir]);
    setText(parts.filter((p) => !isEmail(p)).join(" "));
  };

  const remove = (key: string) => onChange(value.filter((v) => v.key !== key));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ";" || e.key === ",") {
      e.preventDefault();
      commit();
    } else if (e.key === "Backspace" && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div
      className="flex min-h-9 flex-wrap items-center gap-1 rounded-md border bg-background px-2 py-1 focus-within:ring-1 focus-within:ring-ring"
      onClick={() => inputRef.current?.focus()}
    >
      {value.map((c) => {
        const detalhe =
          c.kind === "group"
            ? members.filter((m) => m.group_id === c.groupId).map((m) => m.email).join("; ")
            : c.email;
        return (
          <span
            key={c.key}
            title={detalhe || msg("Grupo sem e-mails")}
            className={cn(
              "flex items-center gap-1 rounded px-1.5 py-0.5 text-xs",
              c.kind === "group" ? "bg-blue-100 font-semibold text-blue-900" : "bg-muted",
            )}
          >
            {c.label}
            <button
              type="button"
              aria-label={msg("Remover {label}", { "label": c.label })}
              onClick={(e) => {
                e.stopPropagation();
                remove(c.key);
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
      <input
        ref={inputRef}
        value={text}
        placeholder={value.length ? "" : placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        className="min-w-[160px] flex-1 bg-transparent text-xs outline-none"
      />
    </div>
  );
}