import React, { useEffect, useRef, useState } from 'react';
import Highcharts from 'highcharts';
import HighchartsReact from 'highcharts-react-official';
import * as XLSX from 'xlsx';
import { Settings, Download } from 'react-feather';
import {
  Card,
  CardHeader,
  CardBody,
  Spinner,
  DatePicker,
  SelectInput,
  DropdownMenu,
  ActionListItem,
  Button,
  Switch,
  IconButton,
} from '@faclon-labs/design-sdk';
import { CombinedBarLineChartUIConfig, DataEntry, WidgetEvent } from '../../iosense-sdk/types';
import './CombinedBarLineChart.css';

interface Props {
  config: CombinedBarLineChartUIConfig;
  data: DataEntry[];
  onEvent: (event: WidgetEvent) => void;
}

interface DateRange {
  start: Date;
  end: Date;
}

interface DrillEntry {
  label: string;
  startMs: number;
  endMs: number;
  periodicity: string;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function getValue(key: string, config: unknown, data: DataEntry[]): unknown {
  const entry = data.find((d) => d.key === key);
  return entry !== undefined ? entry.value : getValueAtPath(config, key);
}

function getValueAtPath(obj: unknown, path: string): unknown {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .reduce((acc: unknown, k) => (acc as Record<string, unknown>)?.[k], obj);
}

function isTopicRef(val: unknown): boolean {
  return typeof val === 'string' && /^\{\{.+\}\}$/.test(val.trim());
}

interface ParsedSeries {
  categories: string[];
  values: (number | null)[];
}

function parseSeries(raw: unknown): ParsedSeries | null {
  if (raw === null || raw === undefined || isTopicRef(raw)) return null;

  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0];

    if (Array.isArray(first) && first.length >= 2) {
      return {
        categories: raw.map((item) =>
          new Date(item[0] as number).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        ),
        values: raw.map((item) => {
          const n = parseFloat(String(item[1]));
          return isNaN(n) ? null : n;
        }),
      };
    }

    if (first && typeof first === 'object') {
      const asObj = first as Record<string, unknown>;
      const timeKey = 'time' in asObj ? 'time' : 'timestamp' in asObj ? 'timestamp' : null;
      const valKey = 'value' in asObj ? 'value' : 'data' in asObj ? 'data' : null;

      if (timeKey && valKey) {
        return {
          categories: raw.map((item) => {
            const t = (item as Record<string, unknown>)[timeKey!];
            return new Date(t as string | number).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            });
          }),
          values: raw.map((item) => {
            const v = (item as Record<string, unknown>)[valKey!];
            const n = parseFloat(String(v));
            return isNaN(n) ? null : n;
          }),
        };
      }

      // { name, value, startTime, endTime } — UNS resolveAndCompute shape
      if ('name' in asObj && 'value' in asObj) {
        return {
          categories: raw.map((item) => String((item as Record<string, unknown>).name)),
          values: raw.map((item) => {
            const n = parseFloat(String((item as Record<string, unknown>).value));
            return isNaN(n) ? null : n;
          }),
        };
      }
    }

    if (typeof first === 'number' || typeof first === 'string') {
      return {
        categories: raw.map((_, i) => String(i + 1)),
        values: raw.map((v) => {
          const n = parseFloat(String(v));
          return isNaN(n) ? null : n;
        }),
      };
    }
  }

  const n = parseFloat(String(raw));
  if (!isNaN(n)) return { categories: ['Value'], values: [n] };

  return null;
}

function getPointTimeMs(
  raw: unknown,
  pointIndex: number,
): { startMs: number; endMs: number; label: string } | null {
  if (!Array.isArray(raw) || pointIndex >= raw.length) return null;
  const point = raw[pointIndex] as Record<string, unknown>;
  const st = point.startTime;
  const et = point.endTime;
  if (typeof st !== 'number' || typeof et !== 'number') return null;
  const factor = st < 1e10 ? 1000 : 1;
  return {
    startMs: st * factor,
    endMs: et * factor,
    label: String(point.name ?? pointIndex + 1),
  };
}

// ─── constants ────────────────────────────────────────────────────────────────

const DATE_PRESETS = [
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Past 7 days', value: 'previous_7_days' },
  { label: 'Current Month', value: 'current_month' },
  { label: 'Previous Month', value: 'previous_month' },
];

const PERIODICITIES = ['hourly', 'daily', 'monthly'] as const;

const DRILLDOWN_MAP: Partial<Record<string, string>> = {
  monthly: 'daily',
  daily: 'hourly',
};

// ─── component ────────────────────────────────────────────────────────────────

export function CombinedBarLineChart({ config, data, onEvent }: Props) {
  const [dateRange, setDateRange] = useState<DateRange | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>('previous_7_days');
  const [periodicity, setPeriodicity] = useState<string>('daily');
  const [periodicityOpen, setPeriodicityOpen] = useState(false);
  const [chartHeight, setChartHeight] = useState<number>(300);
  const [drillStack, setDrillStack] = useState<DrillEntry[]>([]);

  // ── runtime display toggles ──
  const [showLegend, setShowLegend] = useState(() => config.style.legend.show);
  const [showDataLabels, setShowDataLabels] = useState(false);
  const [drilldownEnabled, setDrilldownEnabled] = useState(true);

  // ── popover open states ──
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const chartRef = useRef<HighchartsReact.RefObject>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const periodicityRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const drillHandlerRef = useRef<(seriesIdx: number, pointIdx: number) => void>(() => {});

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 0) setChartHeight(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (periodicityRef.current && !periodicityRef.current.contains(e.target as Node)) {
        setPeriodicityOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  useEffect(() => {
    console.log('[CombinedBarLineChart] config received:', config);
  }, [config]);

  useEffect(() => {
    console.log('[CombinedBarLineChart] data received:', data);
    data.forEach((entry) => {
      console.log(`  key="${entry.key}"  value=`, entry.value);
    });
  }, [data]);

  // Sync showLegend when config changes externally
  useEffect(() => {
    setShowLegend(config.style.legend.show);
  }, [config.style.legend.show]);

  drillHandlerRef.current = (seriesIdx: number, pointIdx: number) => {
    if (!drilldownEnabled) return;
    const nextPeriodicity = DRILLDOWN_MAP[periodicity];
    if (!nextPeriodicity) return;

    const raw = getValue(`series[${seriesIdx}].dataSource`, config, data);
    const pt = getPointTimeMs(raw, pointIdx);
    if (!pt) return;

    setDrillStack((prev) => [
      ...prev,
      {
        label: pt.label,
        startMs: dateRange?.start.getTime() ?? pt.startMs,
        endMs: dateRange?.end.getTime() ?? pt.endMs,
        periodicity,
      },
    ]);

    const newRange: DateRange = { start: new Date(pt.startMs), end: new Date(pt.endMs) };
    setDateRange(newRange);
    setPeriodicity(nextPeriodicity);
    onEvent({
      type: 'TIME_CHANGE',
      payload: {
        startTime: String(pt.startMs),
        endTime: String(pt.endMs),
        periodicity: nextPeriodicity,
      },
    });
  };

  const handleDrillBack = () => {
    const prev = drillStack[drillStack.length - 1];
    if (!prev) return;
    setDrillStack((s) => s.slice(0, -1));
    const newRange: DateRange = { start: new Date(prev.startMs), end: new Date(prev.endMs) };
    setDateRange(newRange);
    setPeriodicity(prev.periodicity);
    onEvent({
      type: 'TIME_CHANGE',
      payload: {
        startTime: String(prev.startMs),
        endTime: String(prev.endMs),
        periodicity: prev.periodicity,
      },
    });
  };

  const emitTimeChange = (range: DateRange | null, currentPeriodicity: string) => {
    if (!range) return;
    onEvent({
      type: 'TIME_CHANGE',
      payload: {
        startTime: String(range.start.getTime()),
        endTime: String(range.end.getTime()),
        periodicity: currentPeriodicity,
      },
    });
  };

  const handleRangeChange = (range: DateRange | null) => {
    setDrillStack([]);
    setDateRange(range);
    emitTimeChange(range, periodicity);
  };

  const handlePeriodicity = (p: string) => {
    setPeriodicity(p);
    setPeriodicityOpen(false);
    emitTimeChange(dateRange, p);
  };

  const { style, axes, series: seriesCfg, title } = config;
  const fontSize = style.chart.fontSize;
  const fontColor = style.chart.fontColor;
  const gridLineColor = style.others.gridLineColor;
  const wrapInCard = style.card.wrapInCard;

  // ── loading skeleton ──
  if (data.length === 0) {
    const skeleton = (
      <div className="cblc-widget__skeleton">
        <Spinner size="Medium" label="Loading data…" />
      </div>
    );

    if (!wrapInCard) {
      return (
        <div className="cblc-widget">
          <div className="cblc-widget__title BodyMediumSemibold">{title}</div>
          {skeleton}
        </div>
      );
    }

    return (
      <div className="cblc-widget">
        <Card
          elevation="LowRaised"
          header={<CardHeader title={title || 'Combined Bar Line Chart'} showDivider />}
          body={<CardBody>{skeleton}</CardBody>}
        />
      </div>
    );
  }

  // ── check drilldown capability ──
  const firstRaw = getValue('series[0].dataSource', config, data);
  const canDrillDown =
    drilldownEnabled &&
    !!DRILLDOWN_MAP[periodicity] &&
    Array.isArray(firstRaw) &&
    firstRaw.length > 0 &&
    typeof (firstRaw[0] as Record<string, unknown>).startTime === 'number';

  // ── build Highcharts series ──
  let sharedCategories: string[] = [];
  const parsedSeriesValues: Array<(number | null)[]> = [];

  const hcSeries: Highcharts.SeriesOptionsType[] = seriesCfg.map((s, i) => {
    const raw = getValue(`series[${i}].dataSource`, config, data);
    const parsed = parseSeries(raw);

    if (!sharedCategories.length && parsed?.categories.length) {
      sharedCategories = parsed.categories;
    }
    parsedSeriesValues.push(parsed?.values ?? []);

    return {
      name: s.name,
      type: s.type === 'bar' ? 'column' : 'spline',
      color: s.color,
      yAxis: s.yAxis,
      data: parsed?.values ?? [],
      dataLabels: { enabled: showDataLabels, style: { color: fontColor, fontSize: `${fontSize}px` } },
      point: {
        events: {
          click: function (this: Highcharts.Point) {
            drillHandlerRef.current(i, this.index);
          },
        },
      },
    } as Highcharts.SeriesOptionsType;
  });

  const yAxes: Highcharts.YAxisOptions[] = (axes.yAxis ?? [
    { title: '', opposite: false },
    { title: '', opposite: true },
  ]).map((ax, i) => ({
    title: { text: ax.title || undefined, style: { color: fontColor, fontSize: `${fontSize}px` } },
    opposite: ax.opposite ?? false,
    gridLineColor: i === 0 ? gridLineColor : 'transparent',
    labels: { style: { color: fontColor, fontSize: `${fontSize}px` } },
    lineColor: gridLineColor,
    plotLines: (config.plotLines ?? [])
      .filter((pl) => pl.axis === i)
      .flatMap((pl, plIdx) => {
        const raw = getValue(`plotLines[${plIdx}].value`, config, data);
        const numValue = parseFloat(String(raw));
        if (isNaN(numValue)) return [];
        return [{
          value: numValue,
          color: pl.color,
          width: 2,
          dashStyle: 'Dash' as const,
          zIndex: 5,
          label: { text: pl.label, style: { color: pl.color, fontSize: `${fontSize}px` } },
        }];
      }),
  }));

  const hcOptions: Highcharts.Options = {
    chart: {
      backgroundColor: 'transparent',
      style: { fontFamily: 'Noto Sans Variable, sans-serif' },
      animation: { duration: 300 },
      height: chartHeight,
    },
    title: { text: undefined },
    xAxis: {
      categories: sharedCategories,
      title: {
        text: axes.xAxis?.title || undefined,
        style: { color: fontColor, fontSize: `${fontSize}px` },
      },
      gridLineColor,
      lineColor: gridLineColor,
      tickColor: gridLineColor,
      labels: { style: { color: fontColor, fontSize: `${fontSize}px` } },
    },
    yAxis: yAxes,
    legend: {
      enabled: showLegend,
      itemStyle: { color: fontColor, fontSize: `${fontSize}px`, fontWeight: '400' },
    },
    tooltip: {
      shared: true,
      backgroundColor: 'var(--background-default-intense)',
      borderColor: 'var(--border-gray-default)',
      style: { color: fontColor },
      ...(canDrillDown && {
        footerFormat: '<span style="font-size:10px;color:#999">Click to drill down</span>',
      }),
    },
    plotOptions: {
      column: {
        borderRadius: 3,
        groupPadding: 0.1,
        cursor: canDrillDown ? 'pointer' : 'default',
      },
      spline: {
        lineWidth: 2,
        marker: { radius: 3, enabled: true },
        cursor: canDrillDown ? 'pointer' : 'default',
      },
    },
    series: hcSeries,
    credits: { enabled: false },
  };

  // ── export functions ──
  const exportPNG = () => {
    const chart = chartRef.current?.chart;
    if (!chart) return;
    const svg = (chart as unknown as { getSVG: () => string }).getSVG();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = chart.chartWidth * 2;
      canvas.height = chart.chartHeight * 2;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, chart.chartWidth, chart.chartHeight);
      ctx.drawImage(img, 0, 0, chart.chartWidth, chart.chartHeight);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(pngBlob);
        a.download = `${title || 'chart'}.png`;
        a.click();
      }, 'image/png');
      URL.revokeObjectURL(url);
    };
    img.src = url;
    setExportOpen(false);
  };

  const buildTableData = () => {
    const header = ['Category', ...seriesCfg.map((s) => s.name)];
    const rows = sharedCategories.map((cat, i) =>
      [cat, ...parsedSeriesValues.map((vals) => vals[i] ?? '')],
    );
    return [header, ...rows];
  };

  const exportCSV = () => {
    const rows = buildTableData();
    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'chart'}.csv`;
    a.click();
    setExportOpen(false);
  };

  const exportXLSX = () => {
    const rows = buildTableData();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Chart Data');
    XLSX.writeFile(wb, `${title || 'chart'}.xlsx`);
    setExportOpen(false);
  };

  // ── header action icons ──
  const headerActions = (
    <div className="cblc-widget__header-actions">
      {/* Settings */}
      <div ref={settingsRef} className="cblc-widget__header-popover-anchor">
        <IconButton
          icon={<Settings size={16} />}
          variant="Tertiary"
          size="Small"
          onClick={() => setSettingsOpen((o) => !o)}
        />
        {settingsOpen && (
          <div className="cblc-widget__settings-panel">
            <div className="BodySmallSemibold cblc-widget__settings-title">Display</div>
            <Switch
              label="Show Legend"
              isChecked={showLegend}
              onChange={({ checked }) => setShowLegend(checked)}
            />
            <Switch
              label="Show Data Labels"
              isChecked={showDataLabels}
              onChange={({ checked }) => setShowDataLabels(checked)}
            />
            <Switch
              label="Enable Time Drilldown"
              isChecked={drilldownEnabled}
              onChange={({ checked }) => {
                setDrilldownEnabled(checked);
                if (!checked) setDrillStack([]);
              }}
            />
          </div>
        )}
      </div>

      {/* Export */}
      <div ref={exportRef} className="cblc-widget__header-popover-anchor">
        <IconButton
          icon={<Download size={16} />}
          variant="Tertiary"
          size="Small"
          onClick={() => setExportOpen((o) => !o)}
        />
        {exportOpen && (
          <div className="cblc-widget__export-panel">
            <DropdownMenu>
              <ActionListItem title="Export as PNG" onClick={exportPNG} />
              <ActionListItem title="Export as CSV" onClick={exportCSV} />
              <ActionListItem title="Export as XLSX" onClick={exportXLSX} />
            </DropdownMenu>
          </div>
        )}
      </div>
    </div>
  );

  // ── controls ──
  const periodicitySlot = (
    <div ref={periodicityRef}>
      <SelectInput
        label="Periodicity"
        value={periodicity.charAt(0).toUpperCase() + periodicity.slice(1)}
        isOpen={periodicityOpen}
        onClick={() => setPeriodicityOpen((o) => !o)}
      >
        <DropdownMenu>
          {PERIODICITIES.map((p) => (
            <ActionListItem
              key={p}
              title={p.charAt(0).toUpperCase() + p.slice(1)}
              selectionType="Single"
              isSelected={periodicity === p}
              onClick={() => handlePeriodicity(p)}
            />
          ))}
        </DropdownMenu>
      </SelectInput>
    </div>
  );

  const controls = (
    <div className="cblc-widget__controls">
      <DatePicker
        mode="range"
        rangeValue={dateRange}
        onRangeChange={handleRangeChange}
        presets={DATE_PRESETS}
        selectedPreset={selectedPreset}
        onPresetSelect={setSelectedPreset}
        label="Date Range"
        showPeriodicity
        periodicitySlot={periodicitySlot}
      />
    </div>
  );

  const drillBreadcrumb = drillStack.length > 0 && (
    <div className="cblc-widget__drilldown">
      <Button
        variant="Tertiary"
        color="Primary"
        size="Small"
        label="← Back"
        onClick={handleDrillBack}
      />
      <div className="cblc-widget__drilldown-path BodySmallRegular">
        {drillStack.map((entry, i) => (
          <span key={i}>
            {i > 0 && <span className="cblc-widget__drilldown-sep"> › </span>}
            <span>{entry.label}</span>
          </span>
        ))}
        <span className="cblc-widget__drilldown-sep"> › </span>
        <span className="cblc-widget__drilldown-current BodySmallSemibold">
          {periodicity.charAt(0).toUpperCase() + periodicity.slice(1)}
        </span>
      </div>
    </div>
  );

  const body = (
    <div className="cblc-widget__body">
      {controls}
      {drillBreadcrumb}
      <div className="cblc-widget__chart" ref={chartContainerRef}>
        <HighchartsReact highcharts={Highcharts} options={hcOptions} ref={chartRef} />
      </div>
    </div>
  );

  if (!wrapInCard) {
    return (
      <div className="cblc-widget">
        <div className="cblc-widget__title-row">
          <div className="cblc-widget__title BodyMediumSemibold">{title}</div>
          {headerActions}
        </div>
        {body}
      </div>
    );
  }

  return (
    <div className="cblc-widget">
      <Card
        elevation="LowRaised"
        header={
          <CardHeader
            title={title || 'Combined Bar Line Chart'}
            showDivider
            trailingItem={headerActions}
          />
        }
        body={<CardBody>{body}</CardBody>}
      />
    </div>
  );
}
