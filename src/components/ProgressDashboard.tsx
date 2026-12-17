"use client";
import { useState } from "react";
import Link from "next/link";
import type { GardenState } from "@/types";
import { SCENARIOS, exerciseById, taskTitle } from "@/config/exercises";
import { resetGarden } from "@/services/storage";
import { armName } from "@/lib/hints";
import { useMedia } from "@/hooks/useMedia";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function lastDays(garden: GardenState, DAYS: number) {
  const counts = new Map<string, number>();
  garden.sessions.forEach((s) => {
    if (s.test) return;
    const k = dayKey(new Date(s.startedAt));
    counts.set(k, (counts.get(k) ?? 0) + s.tasks.length);
  });
  const today = new Date();
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - i));
    return { date: d, value: counts.get(dayKey(d)) ?? 0, today: i === DAYS - 1 };
  });
}

const fmtDay = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
const fmtTime = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
const fmtWeek = new Intl.DateTimeFormat("ru-RU", { weekday: "short" });

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

export function ProgressDashboard({ garden }: { garden: GardenState }) {
  const real = garden.sessions.filter((s) => !s.test);
  const stats = [
    { label: "Занятий", value: real.length },
    { label: "Выполнено заданий", value: garden.tasksCompleted },
  ];

  return (
    <div className="grid gap-6">
      <dl className="linen grid grid-cols-2 gap-x-6 gap-y-5 p-6 sm:p-8">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-lg leading-snug text-ink-soft">{s.label}</dt>
            <dd className="tabular text-3xl font-bold">{s.value}</dd>
          </div>
        ))}
      </dl>

      <section className="linen p-6 sm:p-8" aria-labelledby="chart-title">
        <h2 id="chart-title" className="text-2xl font-bold">Задания по дням</h2>
        <ActivityChart garden={garden} />
      </section>

      <section className="linen p-6 sm:p-8" aria-labelledby="history-title">
        <h2 id="history-title" className="text-2xl font-bold">История занятий</h2>
        {garden.sessions.length === 0 ? (
          <div className="mt-4">
            <p className="text-xl text-ink-soft">Здесь появятся ваши занятия.</p>
            <Link href="/session" className="btn btn-primary mt-5">Начать первое занятие</Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {[...garden.sessions].reverse().slice(0, 30).map((s) => {
              const start = new Date(s.startedAt);
              const min = Math.max(1, Math.round((+new Date(s.endedAt) - +start) / 60000));
              return (
                <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-2xl bg-aida px-5 py-4">
                  <div>
                    <p className="text-xl font-semibold">
                      {fmtDay.format(start)}, {fmtTime.format(start)}
                      {s.scenario && <> · {SCENARIOS.find((x) => x.id === s.scenario)?.title}</>}
                      {s.test && <span className="ml-3 rounded-full bg-rose-soft px-2.5 py-0.5 text-sm font-semibold text-[#7d1f3c]">тест</span>}
                    </p>
                    <p className="text-lg text-ink-soft">
                      {tasksText(s.tasks)} · {armName(s.arm)} рука
                      {s.movements?.length ? <><br />{s.movements.map((m) => exerciseById(m).title).join(", ")}</> : null}
                    </p>
                  </div>
                  <p className="tabular text-lg text-ink-soft">
                    {s.reps} {plural(s.reps, "движение", "движения", "движений")} · {min} мин
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-lg leading-relaxed text-ink-soft">
        Это игровая статистика ваших занятий, а не оценка восстановления. О том, как идёт восстановление, расскажет ваш
        врач или реабилитолог.
      </p>
      <ResetButton />
    </div>
  );
}

function tasksText(tasks: string[]) {
  if (!tasks.length) return "Без завершённых заданий";
  const counts = new Map<string, number>();
  tasks.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
  return [...counts].map(([g, n]) => `${taskTitle(g)}${n > 1 ? ` ×${n}` : ""}`).join(", ");
}

function ActivityChart({ garden }: { garden: GardenState }) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  // Телефон: неделя в узком viewBox, чтобы подписи оставались не мельче 14px.
  const wide = useMedia("(min-width: 640px)");
  const data = lastDays(garden, wide ? 14 : 7);
  const hover = data.findIndex(d => dayKey(d.date) === selectedDay);
  const max = Math.max(4, ...data.map((d) => d.value));
  const W = wide ? 700 : 320, H = wide ? 220 : 200, top = 16, bottom = 46, left = 28;
  const fs = wide ? 14 : 16;
  const plotH = H - top - bottom;
  const slot = (W - left) / data.length;
  const bw = Math.min(28, slot - 10);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const ticks = [0, Math.round(max / 2), max];

  return (
    <div className="relative">
      <p className="mt-1 text-lg text-ink-soft">{wide ? "Последние две недели" : "Последняя неделя"}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 block h-auto w-full" role="img" aria-label={`Столбчатый график: выполненные задания по дням за ${data.length} дней`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="#c5d6c3" strokeWidth={1} strokeDasharray={t ? "3 4" : undefined} />
            <text x={left - 8} y={y(t) + 5} textAnchor="end" fontSize={fs} fill="#46604f" className="tabular">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + slot * i + slot / 2;
          const h = Math.max(0, (d.value / max) * plotH);
          const r = Math.min(4, h);
          const x0 = cx - bw / 2, base = top + plotH;
          return (
            <g
              key={dayKey(d.date)}
              tabIndex={0}
              onMouseEnter={() => setSelectedDay(dayKey(d.date))}
              onMouseLeave={() => setSelectedDay(null)}
              onFocus={() => setSelectedDay(dayKey(d.date))}
              onBlur={() => setSelectedDay(null)}
              className="outline-none"
            >
              <rect x={cx - slot / 2} y={top} width={slot} height={plotH + bottom} fill={hover === i ? "#e6efe2" : "transparent"} rx={6} />
              {h > 0 && (
                <path
                  d={`M${x0} ${base} V${base - h + r} Q${x0} ${base - h} ${x0 + r} ${base - h} H${x0 + bw - r} Q${x0 + bw} ${base - h} ${x0 + bw} ${base - h + r} V${base} Z`}
                  fill="#2f6b34"
                />
              )}
              <text x={cx} y={H - 24} textAnchor="middle" fontSize={fs} fill={d.today ? "#1d3a2a" : "#46604f"} fontWeight={d.today ? 700 : 400} className="tabular">
                {d.date.getDate()}
              </text>
              <text x={cx} y={H - 6} textAnchor="middle" fontSize={fs - 1} fill="#46604f">
                {d.today ? "сег." : fmtWeek.format(d.date)}
              </text>
            </g>
          );
        })}
      </svg>
      {data.every((d) => d.value === 0) && (
        <p className="mt-3 text-lg text-ink-soft">Здесь появятся задания, выполненные с камерой.</p>
      )}
      {hover >= 0 && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-base text-white"
          style={{ left: `${((left + slot * hover + slot / 2) / W) * 100}%` }}
          role="status"
        >
          {fmtDay.format(data[hover].date)}: <b className="tabular">{data[hover].value}</b>{" "}
          {plural(data[hover].value, "задание", "задания", "заданий")}
        </div>
      )}
      <table className="sr-only">
        <caption>Задания по дням</caption>
        <tbody>
          {data.map((d) => (
            <tr key={dayKey(d.date)}><th scope="row">{fmtDay.format(d.date)}</th><td className="text-right">{d.value}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResetButton() {
  return (
    <button
      data-manual-only="" className="min-h-14 justify-self-start text-lg font-semibold text-ink-soft underline underline-offset-4"
      onClick={() => {
        if (window.confirm("Начать сад заново? Растения, монеты, капли и покупки будут сброшены. История занятий и настройки руки сохранятся. Отменить сброс нельзя.")) resetGarden();
      }}
    >
      Начать сад заново
    </button>
  );
}
