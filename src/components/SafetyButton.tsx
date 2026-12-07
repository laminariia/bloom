"use client";
import { useEffect, useRef, useState } from "react";
import { HeartPulse, Phone } from "lucide-react";

/** Всегда доступная кнопка: при боли или плохом самочувствии занятие прекращается. */
export function SafetyButton({ onOpen, onStop }: { onOpen?: () => void; onStop: () => void }) {
  const [open, setOpen] = useState(false);
  const stopRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) stopRef.current?.focus(); }, [open]);

  return (
    <>
      <button
        className="btn btn-stop min-h-14 px-5 text-lg"
        onClick={() => { onOpen?.(); setOpen(true); }}
      >
        <HeartPulse className="size-6" aria-hidden />
        <span className="whitespace-nowrap"><span className="sm:hidden">Мне плохо</span><span className="hidden sm:inline">Мне больно или плохо</span></span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
          <div role="alertdialog" aria-modal="true" aria-labelledby="safety-title" className="linen w-full max-w-lg p-8">
            <h2 id="safety-title" className="text-3xl font-bold">Остановитесь и отдохните</h2>
            <p className="mt-4 text-xl leading-relaxed">
              Прекратите упражнение. Сядьте удобно и опустите руку. Если боль или плохое самочувствие не проходят,
              свяжитесь с врачом.
            </p>
            <p className="mt-4 rounded-2xl bg-rose-soft p-4 text-lg leading-relaxed text-[#7d1f3c]">
              Внезапная слабость, онемение, нарушение речи или зрения — звоните <b>103</b> или <b>112</b>.
            </p>
            {/* На телефоне — сразу звонок одним нажатием. */}
            <div className="mt-4 hidden gap-3 pointer-coarse:grid">
              <a href="tel:103" className="btn btn-stop px-4">
                <Phone className="size-6" aria-hidden /> Позвонить 103
              </a>
              <a href="tel:112" className="btn btn-stop px-4">
                <Phone className="size-6" aria-hidden /> Позвонить 112
              </a>
            </div>
            <button ref={stopRef} className="btn btn-primary mt-7 w-full" onClick={onStop}>
              Завершить занятие
            </button>
          </div>
        </div>
      )}
    </>
  );
}
