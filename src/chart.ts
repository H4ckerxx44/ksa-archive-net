// Dependency-free SVG bar chart: builds released per month.

type Dated = { date: string; version: number };

type Month = { key: string; label: string; count: number; first: number; last: number };

const SVG_NS = "http://www.w3.org/2000/svg";
const W = 900;
const H = 320;
const M = {top: 16, right: 16, bottom: 40, left: 40};
const TICKS = 3;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function groupByMonth(builds: Dated[]): Month[]
{
    const counts = new Map<string, Dated[]>();
    for (const b of builds)
    {
        const key = b.date.slice(0, 7);
        counts.set(key, [...(counts.get(key) ?? []), b]);
    }

    // Fill gaps so quiet months still show on the axis.
    const keys = [...counts.keys()].sort();
    const [sy, sm] = keys[0].split("-").map(Number);
    const [ey, em] = keys[keys.length - 1].split("-").map(Number);
    const months: Month[] = [];
    for (let y = sy, m = sm; y < ey || (y === ey && m <= em); m === 12 ? (y++, m = 1) : m++)
    {
        const key = `${y}-${String(m).padStart(2, "0")}`;
        const list = counts.get(key) ?? [];
        const versions = list.map(b => b.version);
        months.push({
            key,
            label: `${MONTHS[m - 1]} ${y}`,
            count: list.length,
            first: versions.length ? Math.min(...versions) : 0,
            last: versions.length ? Math.max(...versions) : 0,
        });
    }
    return months;
}

function el<K extends keyof SVGElementTagNameMap>(
    name: K, attrs: Record<string, string | number> = {}, text?: string,
): SVGElementTagNameMap[K]
{
    const node = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs))
    {
        node.setAttribute(k, String(v));
    }
    if (text !== undefined)
    {
        node.textContent = text;
    }
    return node;
}

function niceMax(v: number, step: number): number
{
    return Math.ceil(v / step) * step;
}

export function renderReleaseChart(container: HTMLElement, summary: HTMLElement, builds: Dated[]): void
{
    const months = groupByMonth(builds);
    const busiest = months.reduce((a, b) => (b.count > a.count ? b : a));
    const avg = builds.length / months.length;
    summary.textContent = `busiest: ${busiest.label} (${busiest.count}) · avg ${avg.toFixed(1)}/month`;

    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const barMax = niceMax(busiest.count, 3 * 5);
    const slot = plotW / months.length;
    const barW = slot * 0.7;
    const x = (i: number) => M.left + slot * i + slot / 2;
    const yBar = (v: number) => M.top + plotH - (v / barMax) * plotH;

    const svg = el("svg", {viewBox: `0 0 ${W} ${H}`, role: "img", class: "chart-svg"});
    svg.appendChild(el("title", {}, "Builds released per month"));

    // Grid + axes
    for (let i = 0; i <= TICKS; i++)
    {
        const y = M.top + (plotH / TICKS) * i;
        svg.appendChild(el("line", {x1: M.left, x2: W - M.right, y1: y, y2: y, class: "chart-grid"}));
        svg.appendChild(el("text", {x: M.left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis"},
            String(Math.round(barMax - (barMax / TICKS) * i))));
    }

    // Bars
    const bars: SVGRectElement[] = [];
    months.forEach((m, i) =>
    {
        const h = (m.count / barMax) * plotH;
        const bar = el("rect", {
            x: x(i) - barW / 2, y: yBar(m.count), width: barW, height: Math.max(h, 0),
            rx: 2, class: "chart-bar",
        });
        bars.push(bar);
        svg.appendChild(bar);
    });

    // X labels: every Nth month, always Jan-ish anchors readable
    const every = months.length > 14 ? 3 : 1;
    months.forEach((m, i) =>
    {
        if (i % every !== 0)
        {
            return;
        }
        const [mon, yr] = m.label.split(" ");
        svg.appendChild(el("text", {x: x(i), y: H - 18, "text-anchor": "middle", class: "chart-axis"}, mon));
        if (mon === "Jan" || i === 0)
        {
            svg.appendChild(el("text", {x: x(i), y: H - 4, "text-anchor": "middle", class: "chart-axis chart-axis--year"}, yr));
        }
    });

    // Hover / focus handling
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;

    const hit = el("rect", {x: M.left, y: M.top, width: plotW, height: plotH, fill: "transparent"});
    svg.appendChild(hit);

    let active = -1;
    function show(i: number): void
    {
        if (active >= 0)
        {
            bars[active].classList.remove("is-active");
        }
        active = i;
        bars[i].classList.add("is-active");
        const m = months[i];
        const range = m.count ? `<br>builds ${m.first}${m.first === m.last ? "" : `–${m.last}`}` : "";
        tip.innerHTML = `<strong>${m.label}</strong><br>${m.count} released${range}`;
        tip.hidden = false;
        tip.style.left = `${(x(i) / W) * 100}%`;
        tip.style.top = `${(yBar(m.count) / H) * 100}%`;
    }
    function hide(): void
    {
        if (active >= 0)
        {
            bars[active].classList.remove("is-active");
        }
        active = -1;
        tip.hidden = true;
    }

    hit.addEventListener("pointermove", e =>
    {
        const rect = svg.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * W - M.left;
        show(Math.max(0, Math.min(months.length - 1, Math.floor(px / slot))));
    });
    hit.addEventListener("pointerleave", hide);

    container.replaceChildren(svg, tip);
}
