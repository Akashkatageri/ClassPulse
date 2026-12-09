import { Chart as ChartJS, LinearScale, LineElement, PointElement, Filler, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { Activity, Check } from 'lucide-react';
import { timeLabel } from '../browser.js';
import { zone } from '../../../shared/rules.js';

ChartJS.register(LinearScale, LineElement, PointElement, Filler, Tooltip);

const palette = { mint: '#37d5a2', amber: '#ffbd6b', rose: '#ff6987' };
const zoneLabels = { mint: 'Class is following', amber: 'Rising friction', rose: 'Elevated confusion' };

// Project checkpoints onto the time axis so closely spaced events stay aligned with the samples.
const markers = {
  id: 'checkpoints',
  afterDatasetsDraw(chart, _args, { times = [] }) {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea) return;
    ctx.save();
    ctx.strokeStyle = '#b2e6d6';
    ctx.fillStyle = '#c0e9dd';
    ctx.font = '11px system-ui';
    times.forEach((time, index) => {
      const x = scales.x.getPixelForValue(time);
      if (x < chartArea.left || x > chartArea.right) return;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.fillText('Addressed @ ' + timeLabel(time), Math.min(x + 4, chartArea.right - 108),
        chartArea.top + 13 + (index % 3) * 14);
    });
    ctx.restore();
  },
};

export function Radar({ state, mark, disabled }) {
  // Anchor the window on the last recorded sample so an ended lecture stays readable.
  // The server timestamps both sample and checkpoint streams.
  const last = state.timeline.at(-1)?.time ?? state.time;
  const currentZone = zone(state.confusionScore);
  const color = palette[currentZone];
  const dataset = {
    datasets: [{
      data: state.timeline.map(({ time, score }) => ({ x: time, y: score })),
      borderColor: color, borderWidth: 2, pointRadius: 0, pointHitRadius: 10,
      tension: 0.24, fill: true,
      backgroundColor: ({ chart }) => {
        const { chartArea, ctx } = chart;
        if (!chartArea) return color + '20';
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        gradient.addColorStop(0, color + '68');
        gradient.addColorStop(1, color + '05');
        return gradient;
      },
    }],
  };
  const options = {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'nearest', intersect: false },
    plugins: {
      checkpoints: { times: state.checkpoints },
      tooltip: { callbacks: { title: items => timeLabel(items[0].parsed.x), label: item => item.parsed.y + '% confusion' } },
    },
    scales: {
      x: {
        type: 'linear', min: last - 180_000, max: last + 1,
        grid: { color: '#23334a' }, ticks: { color: '#a0afc4', maxTicksLimit: 5, callback: timeLabel },
      },
      y: {
        min: 0, max: 100, grid: { color: '#23334a' },
        ticks: { color: '#a0afc4', stepSize: 25, callback: value => value + '%' },
      },
    },
  };

  return <section className="panel radar">
    <div className="section-head">
      <div><p className="eyebrow"><Activity size={15} /> Comprehension radar</p><h2>Live confusion</h2></div>
      <button className="button secondary" disabled={disabled} onClick={mark}><Check size={17} /> Mark Addressed</button>
    </div>
    <div className="radar-score"><strong style={{ color }}>{state.confusionScore}%</strong>
      <span>{zoneLabels[currentZone]}</span>
      {state.activeSlowCount > 0 && <span className="warning-pill">Slow down · {state.activeSlowCount}</span>}
    </div>
    <div className="chart-wrap">
      <Line data={dataset} options={options} plugins={[markers]} aria-label="Confusion over the last three minutes" />
    </div>
    <div className="radar-foot"><span>Rolling 3 minutes</span>
      <div className="legend"><span className="dot mint">Following</span><span className="dot amber">Rising</span>
        <span className="dot rose">High</span></div>
    </div>
  </section>;
}
