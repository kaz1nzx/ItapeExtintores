"use client";
import { useEffect, useRef, useState } from "react";
import { money, daysBefore, summarize, type Store } from "@/lib/domain";

// Par validado para daltonismo contra o fundo branco do painel (ΔE 13.8 em
// deuteranopia). O verde do texto é mais escuro; este vive só no gráfico.
const RED = "#d93a1c";
const TEAL = "#00897a";
const GRID = "#dbd8d2";
const AXIS = "#5f646d";
const INK = "#393e46";
const LEFT = 50;
const FONT = "var(--font-display), sans-serif";

export default function Chart({
  store,
  from,
  to,
}: {
  store: Store;
  from: string;
  to: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // O desenho usa a largura real: no celular o texto não encolhe junto.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(260, Math.round(entry.contentRect.width))),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const narrow = width < 560;
  const right = narrow ? width - 20 : width - 112;
  const labelX = right + 12;
  const count = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const days = Array.from({ length: count }, (_, i) =>
    daysBefore(to, count - i - 1),
  );
  const points = days.map((date) => ({
    date,
    ...summarize(store, date, date),
  }));
  // Marcas em valores redondos: 0, 500, 1.000.
  const top = Math.max(10000, ...points.map((p) => p.revenue));
  const low = Math.min(0, ...points.map((p) => p.profit));
  const rough = (top - low) / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = unit * ([1, 2, 2.5, 5].find((m) => m * unit >= rough) ?? 10);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(top / step) * step;
  const marks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const x = (i: number) => LEFT + (i / Math.max(1, count - 1)) * (right - LEFT);
  const y = (v: number) => 175 - ((v - min) / (max - min)) * 150;
  const trace = (get: (p: (typeof points)[number]) => number) =>
    points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(get(p))}`).join(" ");
  const revenue = trace((p) => p.revenue);
  const profit = trace((p) => p.profit);
  const area = `M${x(0)},${y(0)} ${points
    .map((p, i) => `L${x(i)},${y(p.revenue)}`)
    .join("")} L${x(count - 1)},${y(0)} Z`;
  // Rótulos diretos no fim das linhas: a identidade nunca depende só da cor.
  const last = points.at(-1);
  const revenueLabelY = last ? y(last.revenue) : 0;
  const profitLabelY = !last
    ? 0
    : Math.abs(y(last.profit) - revenueLabelY) < 17
      ? revenueLabelY + 17
      : y(last.profit);
  const selected = hover === null ? null : points[hover];
  const band = (right - LEFT) / Math.max(1, count);
  const tipLines = selected
    ? [
        `${selected.date.slice(8)}/${selected.date.slice(5, 7)}`,
        `Receita  ${money(selected.revenue)}`,
        `Resultado  ${money(selected.profit)}`,
      ]
    : [];
  const tipWidth = Math.max(...tipLines.map((l) => l.length), 0) * 7.6 + 22;
  const flip = selected !== null && x(hover!) + tipWidth + 14 > width;
  // Datas de sobra se atropelam em tela estreita.
  const every = Math.max(1, Math.ceil(count / Math.max(2, Math.floor((right - LEFT) / 74))));
  return (
    <div className="chart-wrap">
      <div ref={box} />
      <div className="chart-legend">
        <span>
          <i className="legend-red" />
          Receita
        </span>
        <span>
          <i className="legend-green" />
          Resultado
        </span>
        {selected && (
          <strong>
            {selected.date.slice(8)}/{selected.date.slice(5, 7)} ·{" "}
            {money(selected.revenue)} / {money(selected.profit)}
          </strong>
        )}
      </div>
      <svg
        className="chart"
        viewBox={`0 0 ${width} 210`}
        role="img"
        aria-label={`Receita e resultado de ${from} a ${to}. Consulte os valores completos na tabela de relatórios.`}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        <defs>
          <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={RED} stopOpacity=".14" />
            <stop offset="100%" stopColor={RED} stopOpacity="0" />
          </linearGradient>
        </defs>
        {marks.map((value) => {
          return (
            <g key={value}>
              <line
                x1={LEFT}
                x2={right}
                y1={y(value)}
                y2={y(value)}
                stroke={GRID}
                strokeDasharray="3 5"
              />
              <text
                x="0"
                y={y(value) + 4}
                fill={AXIS}
                fontSize="14"
                fontFamily={FONT}
              >
                {Math.round(value / 100).toLocaleString("pt-BR")}
              </text>
            </g>
          );
        })}
        <path className="chart-area" d={area} fill="url(#revenue-fill)" />
        <path
          className="chart-line"
          d={revenue}
          pathLength={1}
          fill="none"
          stroke={RED}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          className="chart-line second"
          d={profit}
          pathLength={1}
          fill="none"
          stroke={TEAL}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last && !narrow && (
        <g className="chart-tags">
          <rect x={labelX} y={revenueLabelY - 1} width="9" height="2" fill={RED} />
          <text
            x={labelX + 14}
            y={revenueLabelY + 3}
            fill={INK}
            fontSize="14"
            fontFamily={FONT}
          >
            Receita
          </text>
          <rect x={labelX} y={profitLabelY - 1} width="9" height="2" fill={TEAL} />
          <text
            x={labelX + 14}
            y={profitLabelY + 3}
            fill={INK}
            fontSize="14"
            fontFamily={FONT}
          >
            Resultado
          </text>
        </g>
        )}
        {points.map((p, i) => (
          <g key={p.date}>
            {/* O último dia sempre aparece; o rótulo periódico cede a vez
                quando cairia colado nele. */}
            {(i === count - 1 || (i % every === 0 && i <= count - 1 - every * 0.7)) && (
              <text
                x={x(i)}
                y="203"
                textAnchor="middle"
                fontSize="14"
                fill={AXIS}
                fontFamily={FONT}
              >
                {p.date.slice(8)}/{p.date.slice(5, 7)}
              </text>
            )}
            <rect
              x={x(i) - band / 2}
              y="18"
              width={band}
              height="167"
              fill="transparent"
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
            />
          </g>
        ))}
        {/* Fio-guia e leitura do ponto sob o cursor. */}
        {selected && (
          <g pointerEvents="none">
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1="20"
              y2="180"
              stroke={INK}
              strokeOpacity=".3"
              strokeDasharray="3 4"
            />
            <circle
              cx={x(hover!)}
              cy={y(selected.profit)}
              r="4"
              fill={TEAL}
              stroke="#fff"
              strokeWidth="2"
            />
            <circle
              cx={x(hover!)}
              cy={y(selected.revenue)}
              r="4"
              fill={RED}
              stroke="#fff"
              strokeWidth="2"
            />
            <g
              transform={`translate(${flip ? x(hover!) - tipWidth - 12 : x(hover!) + 12}, 24)`}
            >
              <rect
                width={tipWidth}
                height="66"
                fill="#14161a"
                fillOpacity=".95"
              />
              {tipLines.map((line, i) => (
                <text
                  key={line}
                  x="10"
                  y={20 + i * 18}
                  fill={i === 0 ? "#fff" : "#c8ccd3"}
                  fontSize="14"
                  fontFamily={FONT}
                >
                  {line}
                </text>
              ))}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
