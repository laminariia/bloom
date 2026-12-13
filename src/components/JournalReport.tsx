"use client";

import { useMemo, useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { exerciseById, taskTitle } from "@/config/exercises";
import { armName } from "@/lib/hints";
import { journalReport, measurementGroups } from "@/services/journal";
import { clearJournal } from "@/services/storage";
import { dailyMeasurements, measurementKey, PERIODS, withinPeriod, type PracticePeriod } from "@/services/practice";
import type { GardenState, JournalEntry } from "@/types";

type Report = ReturnType<typeof journalReport>;
const outcome = { completed: "Выполнено", skipped: "Пропущено", stopped: "Остановлено" };
const units = { degrees: "градусы", shoulderWidths: "ширины плеч" };
const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3, useGrouping: false });
const numberText = (n: number | null) => n === null ? "" : decimal.format(n);
const day = (date: string) => date.split("-").reverse().join(".");

/** Одинаковый явный список полей для просмотра и файла. Каждая строка — одна попытка. */
function reportRow(row: JournalEntry, version: number) {
  return {
    "Дата": day(row.date),
    "Упражнение": taskTitle(row.action),
    "Движение": exerciseById(row.movement).title,
    "Рука": armName(row.arm),
    "Итог": outcome[row.outcome],
    "Повторов засчитано": String(row.reps),
    "Повторов по плану": String(row.planned),
    "Единица измерения": units[row.unit],
    "В покое": numberText(row.rest),
    "Комфортный предел": numberText(row.max),
    "Нижний порог задания": numberText(row.targetLow),
    "Верхний порог задания": numberText(row.targetHigh),
    "Наблюдение без пауз и длинных разрывов, с": numberText(row.activeMs === null ? null : row.activeMs / 1000),
    "Из них с распознаванием, с": numberText(row.trackedMs === null ? null : row.trackedMs / 1000),
    "Версия измерения": String(row.measurementVersion),
    "Версия отчёта": String(version),
  };
}

function downloadReport(report: Report) {
  const rows = report.entries.map((row) => reportRow(row, report.version));
  const csvLine = (values: string[]) => values.map((v) => `"${v.replaceAll('"', '""')}"`).join(";");
  const csv = [csvLine(Object.keys(rows[0])), ...rows.map((row) => csvLine(Object.values(row)))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "bloom-activity.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReportPreview({ report }: { report: Report }) {
  const { entries, version } = report;
  const [index, setIndex] = useState(entries.length - 1);
  return (
    <section className="mt-5" aria-labelledby="preview-title">
      <h3 id="preview-title" className="text-xl font-bold">Отчёт для реабилитолога</h3>
      <p className="mt-2 text-ink-soft">
        В файл войдут только записи за выбранный период. Проверьте, что все они ваши.
        Прочерк означает, что замера нет. В файле эта ячейка будет пустой.
      </p>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2">
        <button className="btn btn-quiet min-h-14 px-4" disabled={!index} onClick={() => setIndex(index - 1)}>Назад</button>
        <span className="tabular font-semibold" aria-live="polite">{index + 1} из {entries.length}</span>
        <button className="btn btn-quiet min-h-14 px-4" disabled={index === entries.length - 1} onClick={() => setIndex(index + 1)}>Далее</button>
      </div>
      <dl className="grid gap-x-6 gap-y-3 rounded-2xl bg-aida p-4 sm:grid-cols-2">
        {Object.entries(reportRow(entries[index], version)).map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="tabular font-semibold">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <p className="my-4">
        Файл сохранится без пароля. Bloom ничего не отправит. Передавайте данные только с согласия
        участника по защищённому каналу, согласованному с реабилитологом.
      </p>
      <button className="btn btn-primary px-5 max-sm:w-full" onClick={() => downloadReport(report)}>
        <Download className="size-6" aria-hidden /> Скачать CSV
      </button>
    </section>
  );
}

function Measurements({ entries }: { entries: JournalEntry[] }) {
  const groups = measurementGroups(entries);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const selected = groups.find(([row]) => measurementKey(row) === selectedKey) ?? groups[0];
  if (!selected) return <p className="mt-4">Для сравнения пока нет замеров.</p>;

  const first = selected[0];
  const trend = dailyMeasurements(selected);
  const latest = trend.at(-1)!;
  const oldest = trend[0];
  const recent = (expanded ? [...trend] : trend.slice(-5)).reverse();
  return (
    <section className="mt-5" aria-labelledby="measurements-title">
      <h3 id="measurements-title" className="text-xl font-bold">Замеры по упражнениям</h3>
      <div className="my-3 flex flex-wrap gap-2">
        {groups.map(([row]) => (
          <button
            key={measurementKey(row)}
            className={`btn min-h-14 px-4 py-2 text-lg max-sm:w-full ${measurementKey(first) === measurementKey(row) ? "bg-leaf-soft text-leaf-deep" : "btn-quiet"}`}
            aria-pressed={measurementKey(first) === measurementKey(row)}
            onClick={() => { setSelectedKey(measurementKey(row)); setExpanded(false); }}
          >
            {taskTitle(row.action)} · {armName(row.arm)} рука
          </button>
        ))}
      </div>
      <p className="text-ink-soft">
        Размах при настройке — от положения покоя до комфортного предела, в {first.unit === "degrees" ? "градусах" : "ширинах плеч"}.
        Сравниваем одно задание, одну руку и одну версию измерения. Если замеров за день несколько, берём срединное значение.
        Это не мера восстановления.
      </p>
      {trend.length > 1 && <p className="mt-3 rounded-xl bg-aida p-3">
        Размах за первый и последний день: <strong className="tabular">{numberText(oldest.range)} и {numberText(latest.range)}</strong>
        {" "}({day(oldest.date)} и {day(latest.date)}).
      </p>}
      <p className="mt-3 text-sm text-ink-soft">«В кадре» — доля наблюдения с пригодным сигналом, а не качество движения.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="tabular w-full text-right">
          <caption className="sr-only">{taskTitle(first.action)}, {armName(first.arm)} рука, версия измерения {first.measurementVersion}</caption>
          <thead>
            <tr className="text-ink-soft"><th className="text-left" scope="col">Дата</th><th scope="col">Размах</th><th scope="col">Повторы</th><th scope="col">В кадре</th></tr>
          </thead>
          <tbody>
            {recent.map((row) => (
              <tr className="border-t-2 border-dashed border-aida-hole" key={row.date}>
                <th className="py-2 text-left font-normal whitespace-nowrap" scope="row">{day(row.date)}</th>
                <td>{numberText(row.range)}</td>
                <td>{row.reps} из {row.planned}</td>
                <td>{row.coverage === null ? "—" : `${Math.round(row.coverage * 100)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {trend.length > 5 && (
        <button className="btn btn-quiet mt-2 min-h-14 px-4 text-lg" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Оставить последние пять" : "Показать все замеры"}
        </button>
      )}
    </section>
  );
}

export function JournalReport({ garden }: { garden: GardenState }) {
  const fullReport = useMemo(() => journalReport(garden.journal), [garden.journal]);
  const [period, setPeriod] = useState<PracticePeriod>("all");
  const report = useMemo(() => ({ ...fullReport, entries: withinPeriod(fullReport.entries, period) }), [fullReport, period]);
  const { entries } = report;
  // Если журнал изменился в соседней вкладке, предложим посмотреть новый состав файла.
  const [preview, setPreview] = useState<Report | null>(null);
  const [message, setMessage] = useState("");
  const canDelete = !!(fullReport.entries.length || garden.sessions.length || garden.arm || Object.keys(garden.calibrations).length);

  function removeJournal() {
    if (!window.confirm("Удалить журнал, историю всех занятий, настройки движений и выбор руки в этом браузере? Это нельзя отменить. Сад, награды и ранее скачанные файлы останутся.")) return;
    setPreview(null);
    setMessage(clearJournal() ? "Журнал и история занятий удалены." : "Удалить записи не удалось. Проверьте доступ к хранилищу браузера.");
  }

  return (
    <section className="linen p-5 sm:p-8" aria-labelledby="journal-title">
      <h2 id="journal-title" className="text-2xl font-bold">Журнал упражнений</h2>
      <p className="mt-2 text-ink-soft">Чтобы сохранить незавершённое упражнение, нажмите «Завершить занятие». При закрытии вкладки текущая попытка может не сохраниться.</p>
      {fullReport.entries.length > 0 && <label className="mt-4 flex flex-wrap items-center gap-2 text-lg font-semibold">
        Период журнала
        <select className="btn btn-quiet min-h-14 px-3" value={period} onChange={(e) => {
          const value = e.currentTarget.value;
          const next = PERIODS.find(p => String(p) === value);
          if (next === undefined) return;
          setPeriod(next);
          setPreview(null);
        }}>
          <option value="all">Всё время</option>
          <option value="7">7 дней</option>
          <option value="30">30 дней</option>
        </select>
      </label>}
      {entries.length === 0 ? (
        <p className="mt-2 text-ink-soft">{fullReport.entries.length ? "За выбранный период нет записей." : "Здесь появятся новые упражнения с камерой. Тестовый режим и старые занятия без подробных записей в отчёт не входят."}</p>
      ) : (
        <>
          <p className="tabular mt-1 text-ink-soft">
            {day(entries[0].date)}{entries[0].date !== entries.at(-1)!.date && ` — ${day(entries.at(-1)!.date)}`}
          </p>
          <dl className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Дней с повторами", new Set(entries.filter(row => row.reps > 0).map(row => row.date)).size],
              ["Выполнено", entries.filter(row => row.outcome === "completed").length],
              ["Повторов", entries.reduce((sum, row) => sum + row.reps, 0)],
              ["По плану", entries.reduce((sum, row) => sum + row.planned, 0)],
              ["Пропусков", entries.filter((row) => row.outcome === "skipped").length],
              ["Остановок", entries.filter((row) => row.outcome === "stopped").length],
            ].map(([label, value]) => (
              <div className="flex flex-col-reverse justify-end" key={label}>
                <dt className="text-ink-soft">{label}</dt>
                <dd className="tabular text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mb-4 text-ink-soft">
            Здесь только занятия с камерой. Данные хранятся в этом браузере. Обсудите изменения с реабилитологом.
          </p>
          <button
            className="btn btn-quiet px-4 max-sm:w-full"
            aria-expanded={preview === report}
            onClick={() => setPreview(preview === report ? null : report)}
          >
            <FileText className="size-6 shrink-0" aria-hidden /> {preview === report ? "Скрыть отчёт" : "Посмотреть отчёт"}
          </button>
          {preview === report ? <ReportPreview report={report} /> : <Measurements key={period} entries={entries} />}
        </>
      )}
      {canDelete && (
        <button className="mt-4 inline-flex min-h-14 items-center gap-2 font-semibold text-ink-soft underline underline-offset-4" onClick={removeJournal}>
          <Trash2 className="size-5" aria-hidden /> Удалить журнал
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
