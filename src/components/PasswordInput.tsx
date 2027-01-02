"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, RefreshCw } from "lucide-react";

function secureRandomInt(max: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value = 0;
  do {
    crypto.getRandomValues(arr);
    value = arr[0] ?? 0;
  } while (value >= limit);
  return value % max;
}

function generateStrongPassword(length = 16): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*-_";
  const all = upper + lower + digits + symbols;

  const chars = [
    upper.charAt(secureRandomInt(upper.length)),
    lower.charAt(secureRandomInt(lower.length)),
    digits.charAt(secureRandomInt(digits.length)),
    symbols.charAt(secureRandomInt(symbols.length)),
  ];

  for (let i = 4; i < length; i += 1) {
    chars.push(all.charAt(secureRandomInt(all.length)));
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = secureRandomInt(i + 1);
    const tmp = chars[i] ?? "";
    chars[i] = chars[j] ?? "";
    chars[j] = tmp;
  }

  return chars.join("");
}

export function PasswordInput({
  id,
  value,
  onChange,
  onGenerate,
  allowGenerate = false,
  placeholder,
  autoComplete,
  required = false,
  disabled = false,
  minLength,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onGenerate?: (generated: string) => void;
  allowGenerate?: boolean;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyText(text: string) {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted browser contexts.
    }
  }

  function handleGenerate() {
    const generated = generateStrongPassword(16);
    onChange(generated);
    onGenerate?.(generated);
    setVisible(true);
    void copyText(generated);
  }

  return (
    <div className="w-full">
      <div className="relative flex items-center">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          minLength={minLength}
          className="input"
          style={{ paddingRight: allowGenerate ? "5.75rem" : "3.25rem" }}
        />
        <div className="absolute right-1 flex items-center">
          {allowGenerate && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleGenerate}
              aria-label="Generate Password"
              title="Generate Password"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            title={visible ? "Hide password" : "Show password"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {allowGenerate && copied && (
        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <Check className="h-3 w-3" />
          <span>Generated &amp; copied</span>
        </div>
      )}
      {allowGenerate && !copied && value.length > 0 && visible && (
        <button
          type="button"
          onClick={() => void copyText(value)}
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
        >
          <Copy className="h-3 w-3" />
          <span>Copy password</span>
        </button>
      )}
    </div>
  );
}
