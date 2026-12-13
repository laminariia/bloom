"use client";

import Link from "next/link";
import { Sprout } from "lucide-react";
import type { GardenState } from "@/types";
import { journalReport } from "@/services/journal";
import { practiceDays } from "@/services/practice";

const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });

export function GardenPractice({ garden }: { garden: GardenState }) {
  const days = practiceDays(journalReport(garden.journal).entries);
  const anyPractice = days.some(d => d.practiced);
  return (
    <section className="linen mt-5 p-4 sm:p-6" aria-labelledby="garden-practice-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="garden-practice-title" className="text-2xl font-bold">Следы в саду</h2>
        <Link href="/progress" className="inline-flex min-h-11 items-center font-semibold text-leaf-deep underline underline-offset-4">
          Мой прогресс
        </Link>
      </div>
      <p className="mt-2 text-lg text-ink-soft">
        {anyPractice ? "Росток отмечает день, когда удалось сделать хотя бы одно движение с камерой."
          : "Здесь появится первый росток после занятия с камерой."}
        {" "}Отдых ничего не обнуляет: награды в саду сохраняются.
      </p>
      <ul className="mt-4 grid grid-cols-7 gap-1 sm:max-w-lg sm:gap-2" aria-label="Последние семь дней">
        {days.map(({ date, practiced }) => (
          <li key={date} className={`grid min-h-14 content-center justify-items-center rounded-xl py-1 ${practiced ? "bg-leaf-soft text-leaf-deep" : "bg-aida text-ink-soft"}`}>
            <span className="sr-only">{fullDay.format(new Date(date))}: {practiced ? "отмечено занятие" : "нет записи о занятии"}</span>
            <span className="text-sm font-semibold" aria-hidden>{weekday.format(new Date(date))}</span>
            {practiced ? <Sprout className="size-5" aria-hidden /> : <span className="size-5 text-center" aria-hidden>·</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
