import type { ReactNode } from "react";
import type { Language } from "@/lib/contractor";
import { buildEstimate, type Breakdown } from "@/lib/estimate";
import { lineNames, moneyRange } from "@/lib/money-texts";
import { REQUEST_TEXTS } from "@/lib/request-texts";

export function EstimateView({
  breakdown,
  language,
  children,
}: {
  breakdown: Breakdown;
  language: Language;
  children: ReactNode;
}) {
  const texts = REQUEST_TEXTS[language];
  const names = lineNames(language);
  const { rows, low, high } = buildEstimate(breakdown.numbers);
  return (
    <section className="mt-6 flex flex-col gap-4 rounded-2xl border-2 border-neutral-300 p-4">
      <h2 className="text-xl font-bold">{texts.estimate}</h2>
      <p className="text-2xl font-bold">{moneyRange(low, high, language)}</p>
      <p className="text-sm text-neutral-700">{texts.estimateNote}</p>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div key={row.type} className="flex flex-wrap justify-between gap-x-4 border-t border-neutral-200 py-2">
            <dt>{names[row.type]}{row.type === "iva" && ` ${breakdown.numbers.ivaPercent} %`}</dt>
            <dd className="ml-auto text-right tabular-nums">{moneyRange(row.low, row.high, language)}</dd>
          </div>
        ))}
      </dl>
      {breakdown.customerNotes && (
        <div>
          <h3 className="font-semibold">{texts.notes}</h3>
          <p className="break-words whitespace-pre-wrap">{breakdown.customerNotes}</p>
        </div>
      )}
      {children}
    </section>
  );
}
