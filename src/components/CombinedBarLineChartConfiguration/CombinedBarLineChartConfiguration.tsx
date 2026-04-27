import React, { useEffect, useState } from 'react';
import {
  Tabs,
  TabItem,
  Accordion,
  AccordionItem,
  TextInput,
  Switch,
  Button,
  IconButton,
  Divider,
  SelectInput,
  DropdownMenu,
  ActionListItem,
  ActionListItemGroup,
} from '@faclon-labs/design-sdk';
import {
  CombinedBarLineChartEnvelope,
  CombinedBarLineChartUIConfig,
  DynamicBinding,
  PlotLineConfig,
  SeriesUIConfig,
  TimeConfig,
} from '../../iosense-sdk/types';
import { ColorInput } from '../ColorInput/ColorInput';
import './CombinedBarLineChartConfiguration.css';

interface Props {
  envelope?: CombinedBarLineChartEnvelope;
  authentication?: string;
  onChange: (envelope: CombinedBarLineChartEnvelope) => void;
}

// ─── bindable field scanner ────────────────────────────────────────────────────

const VARIABLE_REGEX = /^\{\{(.+)\}\}$/;

function buildDynamicBindingPathList(uiConfig: CombinedBarLineChartUIConfig): DynamicBinding[] {
  const paths: DynamicBinding[] = [];

  function walk(obj: unknown, currentPath: string): void {
    if (obj === null || obj === undefined) return;
    if (typeof obj === 'string') {
      const match = VARIABLE_REGEX.exec(obj.trim());
      if (match) paths.push({ key: currentPath, topic: match[1] });
      return;
    }
    if (Array.isArray(obj)) {
      obj.forEach((item, index) => walk(item, `${currentPath}[${index}]`));
      return;
    }
    if (typeof obj === 'object') {
      Object.entries(obj as Record<string, unknown>).forEach(([key, val]) => {
        walk(val, currentPath ? `${currentPath}.${key}` : key);
      });
    }
  }

  walk(uiConfig, '');
  return paths;
}

// ─── form state types ──────────────────────────────────────────────────────────

interface SeriesForm {
  id: string;
  name: string;
  type: 'bar' | 'line';
  color: string;
  yAxis: 0 | 1;
  dataSource: string; // user types "{{iosense/plant1/.../sensor/daily}}"
}

interface PlotLineForm {
  id: string;
  value: string; // string for controlled input, parsed to number on emit
  color: string;
  label: string;
  axis: 0 | 1;
}

const DEFAULT_PLOTLINE: PlotLineForm = {
  id: '',
  value: '',
  color: '#FF4444',
  label: 'Threshold',
  axis: 0,
};

type TabId = 'data' | 'style' | 'time';

const DEFAULT_SERIES: SeriesForm = {
  id: '',
  name: 'Series 1',
  type: 'bar',
  color: '#4A90D9',
  yAxis: 0,
  dataSource: '',
};

// ─── envelope builder ──────────────────────────────────────────────────────────

function buildEnvelope(
  existing: CombinedBarLineChartEnvelope | undefined,
  title: string,
  series: SeriesForm[],
  plotLines: PlotLineForm[],
  leftAxisTitle: string,
  rightAxisTitle: string,
  xAxisTitle: string,
  style: CombinedBarLineChartUIConfig['style'],
  timeConfig: TimeConfig | undefined,
): CombinedBarLineChartEnvelope {
  const uiConfig: CombinedBarLineChartUIConfig = {
    title,
    series: series.map((s, i) => ({
      _id: s.id || `s${i}`,
      name: s.name,
      type: s.type,
      color: s.color,
      yAxis: s.yAxis,
      dataSource: s.dataSource,
    } as SeriesUIConfig)),
    plotLines: plotLines.map((pl, i) => ({
      id: pl.id || `pl${i}`,
      value: pl.value.trim(),
      color: pl.color,
      label: pl.label,
      axis: pl.axis,
    } as PlotLineConfig)),
    axes: {
      xAxis: { title: xAxisTitle },
      yAxis: [
        { title: leftAxisTitle, opposite: false },
        { title: rightAxisTitle, opposite: true },
      ],
    },
    style,
  };

  return {
    _id: existing?._id ?? `cblc_${Date.now()}`,
    type: 'CombinedBarLineChart',
    general: { title },
    ...(timeConfig ? { timeConfig } : {}),
    uiConfig,
    dynamicBindingPathList: buildDynamicBindingPathList(uiConfig),
  };
}

// ─── extract form state from existing envelope ─────────────────────────────────

function extractSeries(env: CombinedBarLineChartEnvelope): SeriesForm[] {
  return (env.uiConfig?.series ?? []).map((s) => ({
    id: s._id,
    name: s.name,
    type: s.type,
    color: s.color,
    yAxis: s.yAxis,
    dataSource: s.dataSource,
  }));
}

function extractPlotLines(env: CombinedBarLineChartEnvelope): PlotLineForm[] {
  return (env.uiConfig?.plotLines ?? []).map((pl) => ({
    id: pl.id,
    value: pl.value === null || pl.value === undefined ? '' : String(pl.value),
    color: pl.color,
    label: pl.label,
    axis: pl.axis,
  }));
}

// ─── component ────────────────────────────────────────────────────────────────

export function CombinedBarLineChartConfiguration({ envelope, onChange }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('data');
  const [title, setTitle] = useState('');
  const [series, setSeries] = useState<SeriesForm[]>([{ ...DEFAULT_SERIES, id: `s0_${Date.now()}` }]);
  const [plotLines, setPlotLines] = useState<PlotLineForm[]>([]);
  const [leftAxisTitle, setLeftAxisTitle] = useState('');
  const [rightAxisTitle, setRightAxisTitle] = useState('');
  const [xAxisTitle, setXAxisTitle] = useState('');
  const [style, setStyle] = useState<CombinedBarLineChartUIConfig['style']>({
    card: { wrapInCard: true },
    chart: { fontSize: 12, fontColor: '#666666' },
    legend: { show: true },
    others: { gridLineColor: '#e0e0e0' },
  });
  const [timeConfig, setTimeConfig] = useState<TimeConfig | undefined>(undefined);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  useEffect(() => {
    if (!envelope) return;
    setTitle(envelope.general?.title ?? '');
    const extracted = extractSeries(envelope);
    setSeries(extracted.length > 0 ? extracted : [{ ...DEFAULT_SERIES, id: `s0_${Date.now()}` }]);
    setPlotLines(extractPlotLines(envelope));
    const axes = envelope.uiConfig?.axes;
    setLeftAxisTitle(axes?.yAxis?.[0]?.title ?? '');
    setRightAxisTitle(axes?.yAxis?.[1]?.title ?? '');
    setXAxisTitle(axes?.xAxis?.title ?? '');
    if (envelope.uiConfig?.style) setStyle(envelope.uiConfig.style);
    if (envelope.timeConfig) setTimeConfig(envelope.timeConfig);
  }, [envelope]);

  function emit(
    _title = title,
    _series = series,
    _plotLines = plotLines,
    _la = leftAxisTitle,
    _ra = rightAxisTitle,
    _xa = xAxisTitle,
    _style = style,
    _tc = timeConfig,
  ) {
    const produced = buildEnvelope(envelope, _title, _series, _plotLines, _la, _ra, _xa, _style, _tc);
    console.log('[CombinedBarLineChartConfiguration] envelope produced:', produced);
    console.log('[CombinedBarLineChartConfiguration] dynamicBindingPathList:', produced.dynamicBindingPathList);
    onChange(produced);
  }

  function addSeries() {
    const idx = series.length;
    const next: SeriesForm = {
      ...DEFAULT_SERIES,
      id: `s${idx}_${Date.now()}`,
      name: `Series ${idx + 1}`,
      type: idx % 2 === 0 ? 'bar' : 'line',
      color: idx % 2 === 0 ? '#4A90D9' : '#E0853A',
      yAxis: (idx % 2 === 0 ? 0 : 1) as 0 | 1,
    };
    const updated = [...series, next];
    setSeries(updated);
    emit(title, updated);
  }

  function removeSeries(idx: number) {
    const updated = series.filter((_, i) => i !== idx);
    setSeries(updated);
    emit(title, updated);
  }

  function updateSeries(idx: number, patch: Partial<SeriesForm>) {
    const updated = series.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setSeries(updated);
    emit(title, updated);
  }

  function addPlotLine() {
    const updated = [...plotLines, { ...DEFAULT_PLOTLINE, id: `pl${plotLines.length}_${Date.now()}` }];
    setPlotLines(updated);
    emit(title, series, updated);
  }

  function removePlotLine(idx: number) {
    const updated = plotLines.filter((_, i) => i !== idx);
    setPlotLines(updated);
    emit(title, series, updated);
  }

  function updatePlotLine(idx: number, patch: Partial<PlotLineForm>) {
    const updated = plotLines.map((pl, i) => (i === idx ? { ...pl, ...patch } : pl));
    setPlotLines(updated);
    emit(title, series, updated);
  }

  function updateStyle(patch: Partial<CombinedBarLineChartUIConfig['style']>) {
    const updated = { ...style, ...patch };
    setStyle(updated);
    emit(title, series, plotLines, leftAxisTitle, rightAxisTitle, xAxisTitle, updated);
  }

  const dd = (id: string) => id;
  const toggleDropdown = (id: string) => setOpenDropdown((prev) => (prev === id ? null : id));

  return (
    <div className="cblc-config">
      <Tabs variant="Bordered" size="Medium">
        <TabItem label="Data" isSelected={activeTab === 'data'} onClick={() => setActiveTab('data')} />
        <TabItem label="Style" isSelected={activeTab === 'style'} onClick={() => setActiveTab('style')} />
        <TabItem label="Time" isSelected={activeTab === 'time'} onClick={() => setActiveTab('time')} />
      </Tabs>

      {/* ── DATA TAB ── */}
      {activeTab === 'data' && (
        <div className="cblc-config__tab-content">
          <Accordion mode="multiple" defaultExpandedKeys={['general', 'series', 'plotlines']}>

            <AccordionItem value="general" title="General">
              <div className="cblc-config__section">
                <TextInput
                  label="Widget Title"
                  placeholder="e.g. Energy vs Temperature"
                  value={title}
                  onChange={({ value }) => { setTitle(value); emit(value); }}
                />
              </div>
            </AccordionItem>

            <AccordionItem value="series" title="Data Series">
              <div className="cblc-config__section">
                {series.map((s, idx) => (
                  <div key={s.id} className="cblc-config__series-entry">
                    <div className="cblc-config__series-header">
                      <span className="BodySmallSemibold cblc-config__series-label">
                        Series {idx + 1}
                      </span>
                      {series.length > 1 && (
                        <IconButton
                          icon={<span>✕</span>}
                          variant="Tertiary"
                          color="Negative"
                          size="XSmall"
                          onClick={() => removeSeries(idx)}
                        />
                      )}
                    </div>

                    <TextInput
                      label="Name"
                      placeholder="e.g. Energy (kWh)"
                      value={s.name}
                      onChange={({ value }) => updateSeries(idx, { name: value })}
                    />

                    {/* Bindable field — user types {{iosense/...}} UNS topic */}
                    <TextInput
                      label="Data Source"
                      placeholder="e.g. {{iosense/plant1/energy/line1/panelA/DEVICE/analytics/energy/daily}}"
                      value={s.dataSource}
                      onChange={({ value }) => updateSeries(idx, { dataSource: value })}
                    />

                    <div className="cblc-config__row">
                      <SelectInput
                        label="Chart Type"
                        value={s.type === 'bar' ? 'Bar' : 'Line'}
                        isOpen={openDropdown === dd(`type-${idx}`)}
                        onClick={() => toggleDropdown(`type-${idx}`)}
                      >
                        <DropdownMenu>
                          <ActionListItemGroup>
                            <ActionListItem
                              title="Bar"
                              isSelected={s.type === 'bar'}
                              onClick={() => { updateSeries(idx, { type: 'bar' }); setOpenDropdown(null); }}
                            />
                            <ActionListItem
                              title="Line"
                              isSelected={s.type === 'line'}
                              onClick={() => { updateSeries(idx, { type: 'line' }); setOpenDropdown(null); }}
                            />
                          </ActionListItemGroup>
                        </DropdownMenu>
                      </SelectInput>

                      <SelectInput
                        label="Y-Axis"
                        value={s.yAxis === 0 ? 'Left' : 'Right'}
                        isOpen={openDropdown === dd(`yaxis-${idx}`)}
                        onClick={() => toggleDropdown(`yaxis-${idx}`)}
                      >
                        <DropdownMenu>
                          <ActionListItemGroup>
                            <ActionListItem
                              title="Left"
                              isSelected={s.yAxis === 0}
                              onClick={() => { updateSeries(idx, { yAxis: 0 }); setOpenDropdown(null); }}
                            />
                            <ActionListItem
                              title="Right"
                              isSelected={s.yAxis === 1}
                              onClick={() => { updateSeries(idx, { yAxis: 1 }); setOpenDropdown(null); }}
                            />
                          </ActionListItemGroup>
                        </DropdownMenu>
                      </SelectInput>
                    </div>

                    <ColorInput
                      label="Color"
                      value={s.color}
                      onChange={(hex) => updateSeries(idx, { color: hex })}
                    />

                    {idx < series.length - 1 && <Divider />}
                  </div>
                ))}

                <div className="cblc-config__add-btn">
                  <Button
                    variant="Secondary"
                    color="Primary"
                    size="Small"
                    label="+ Add Series"
                    onClick={addSeries}
                  />
                </div>
              </div>
            </AccordionItem>

            <AccordionItem value="plotlines" title="Plot Lines">
              <div className="cblc-config__section">
                {plotLines.map((pl, idx) => (
                  <div key={pl.id} className="cblc-config__series-entry">
                    <div className="cblc-config__series-header">
                      <span className="BodySmallSemibold cblc-config__series-label">
                        Plot Line {idx + 1}
                      </span>
                      <IconButton
                        icon={<span>✕</span>}
                        variant="Tertiary"
                        color="Negative"
                        size="XSmall"
                        onClick={() => removePlotLine(idx)}
                      />
                    </div>

                    <TextInput
                      label="Label"
                      placeholder="e.g. Target"
                      value={pl.label}
                      onChange={({ value }) => updatePlotLine(idx, { label: value })}
                    />

                    <TextInput
                      label="Value"
                      placeholder="e.g. 1000 or {{iosense/plant/.../sensor}}"
                      value={pl.value}
                      onChange={({ value }) => updatePlotLine(idx, { value })}
                    />

                    <div className="cblc-config__row">
                      <ColorInput
                        label="Color"
                        value={pl.color}
                        onChange={(hex) => updatePlotLine(idx, { color: hex })}
                      />

                      <SelectInput
                        label="Y-Axis"
                        value={pl.axis === 0 ? 'Left' : 'Right'}
                        isOpen={openDropdown === `pl-axis-${idx}`}
                        onClick={() => toggleDropdown(`pl-axis-${idx}`)}
                      >
                        <DropdownMenu>
                          <ActionListItemGroup>
                            <ActionListItem
                              title="Left"
                              isSelected={pl.axis === 0}
                              onClick={() => { updatePlotLine(idx, { axis: 0 }); setOpenDropdown(null); }}
                            />
                            <ActionListItem
                              title="Right"
                              isSelected={pl.axis === 1}
                              onClick={() => { updatePlotLine(idx, { axis: 1 }); setOpenDropdown(null); }}
                            />
                          </ActionListItemGroup>
                        </DropdownMenu>
                      </SelectInput>
                    </div>

                    {idx < plotLines.length - 1 && <Divider />}
                  </div>
                ))}

                <div className="cblc-config__add-btn">
                  <Button
                    variant="Secondary"
                    color="Primary"
                    size="Small"
                    label="+ Add Plot Line"
                    onClick={addPlotLine}
                  />
                </div>
              </div>
            </AccordionItem>
          </Accordion>
        </div>
      )}

      {/* ── STYLE TAB ── */}
      {activeTab === 'style' && (
        <div className="cblc-config__tab-content">
          <Accordion mode="multiple" defaultExpandedKeys={['card', 'axes', 'chart']}>

            <AccordionItem value="card" title="Card">
              <div className="cblc-config__section">
                <Switch
                  label="Wrap in card"
                  isChecked={style.card.wrapInCard}
                  onChange={({ checked }) => updateStyle({ card: { wrapInCard: checked } })}
                />
              </div>
            </AccordionItem>

            <AccordionItem value="axes" title="Axes">
              <div className="cblc-config__section">
                <TextInput
                  label="X-Axis Title"
                  placeholder="e.g. Date"
                  value={xAxisTitle}
                  onChange={({ value }) => {
                    setXAxisTitle(value);
                    emit(title, series, plotLines, leftAxisTitle, rightAxisTitle, value);
                  }}
                />
                <TextInput
                  label="Left Y-Axis Title"
                  placeholder="e.g. Energy (kWh)"
                  value={leftAxisTitle}
                  onChange={({ value }) => {
                    setLeftAxisTitle(value);
                    emit(title, series, plotLines, value, rightAxisTitle, xAxisTitle);
                  }}
                />
                <TextInput
                  label="Right Y-Axis Title"
                  placeholder="e.g. Temperature (°C)"
                  value={rightAxisTitle}
                  onChange={({ value }) => {
                    setRightAxisTitle(value);
                    emit(title, series, plotLines, leftAxisTitle, value, xAxisTitle);
                  }}
                />
              </div>
            </AccordionItem>

            <AccordionItem value="chart" title="Chart Style">
              <div className="cblc-config__section">
                <TextInput
                  label="Font Size"
                  type="number"
                  placeholder="12"
                  value={String(style.chart.fontSize)}
                  onChange={({ value }) =>
                    updateStyle({ chart: { ...style.chart, fontSize: parseInt(value, 10) || 12 } })
                  }
                />
                <ColorInput
                  label="Font Color"
                  value={style.chart.fontColor}
                  onChange={(hex) => updateStyle({ chart: { ...style.chart, fontColor: hex } })}
                />
                <ColorInput
                  label="Grid Line Color"
                  value={style.others.gridLineColor}
                  onChange={(hex) => updateStyle({ others: { gridLineColor: hex } })}
                />
                <Switch
                  label="Show Legend"
                  isChecked={style.legend.show}
                  onChange={({ checked }) => updateStyle({ legend: { show: checked } })}
                />
              </div>
            </AccordionItem>
          </Accordion>
        </div>
      )}

      {/* ── TIME TAB ── */}
      {activeTab === 'time' && (
        <div className="cblc-config__tab-content">
          <Accordion mode="multiple" defaultExpandedKeys={['window']}>
            <AccordionItem value="window" title="Time Window">
              <div className="cblc-config__section">
                <TextInput
                  label="Timezone"
                  placeholder="Asia/Kolkata"
                  value={timeConfig?.timezone ?? ''}
                  onChange={({ value }) => {
                    const updated = { ...(timeConfig ?? defaultTimeConfig()), timezone: value };
                    setTimeConfig(updated);
                    emit(title, series, plotLines, leftAxisTitle, rightAxisTitle, xAxisTitle, style, updated);
                  }}
                />

                <SelectInput
                  label="Default Duration"
                  value={durationLabel(timeConfig?.defaultDuration ?? 'last7days')}
                  isOpen={openDropdown === 'duration'}
                  onClick={() => toggleDropdown('duration')}
                >
                  <DropdownMenu>
                    <ActionListItemGroup>
                      {DURATION_OPTIONS.map((d) => (
                        <ActionListItem
                          key={d.id}
                          title={d.label}
                          isSelected={(timeConfig?.defaultDuration ?? 'last7days') === d.id}
                          onClick={() => {
                            const updated = {
                              ...(timeConfig ?? defaultTimeConfig()),
                              defaultDuration: d.id,
                            };
                            setTimeConfig(updated);
                            setOpenDropdown(null);
                            emit(title, series, plotLines, leftAxisTitle, rightAxisTitle, xAxisTitle, style, updated);
                          }}
                        />
                      ))}
                    </ActionListItemGroup>
                  </DropdownMenu>
                </SelectInput>

                <SelectInput
                  label="Default Periodicity"
                  value={capitalize(timeConfig?.defaultPeriodicity ?? 'daily')}
                  isOpen={openDropdown === 'periodicity'}
                  onClick={() => toggleDropdown('periodicity')}
                >
                  <DropdownMenu>
                    <ActionListItemGroup>
                      {(['minute', 'hourly', 'daily', 'weekly', 'monthly'] as const).map((p) => (
                        <ActionListItem
                          key={p}
                          title={capitalize(p)}
                          isSelected={(timeConfig?.defaultPeriodicity ?? 'daily') === p}
                          onClick={() => {
                            const updated = {
                              ...(timeConfig ?? defaultTimeConfig()),
                              defaultPeriodicity: p,
                            };
                            setTimeConfig(updated);
                            setOpenDropdown(null);
                            emit(title, series, plotLines, leftAxisTitle, rightAxisTitle, xAxisTitle, style, updated);
                          }}
                        />
                      ))}
                    </ActionListItemGroup>
                  </DropdownMenu>
                </SelectInput>
              </div>
            </AccordionItem>
          </Accordion>
        </div>
      )}
    </div>
  );
}

// ─── helpers ──────────────────────────────────────────────────────────────────

const DURATION_OPTIONS = [
  { id: 'today', label: 'Today', x: 1, xPeriod: 'day' },
  { id: 'yesterday', label: 'Yesterday', x: 2, xPeriod: 'day' },
  { id: 'last7days', label: 'Last 7 Days', x: 7, xPeriod: 'day' },
  { id: 'last30days', label: 'Last 30 Days', x: 30, xPeriod: 'day' },
  { id: 'mtd', label: 'MTD', x: 1, xPeriod: 'month' },
];

function durationLabel(id: string): string {
  return DURATION_OPTIONS.find((d) => d.id === id)?.label ?? id;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function defaultTimeConfig(): TimeConfig {
  return {
    timezone: 'Asia/Kolkata',
    type: 'local',
    startTime: null,
    endTime: null,
    defaultDuration: 'last7days',
    allDurations: DURATION_OPTIONS,
    defaultPeriodicity: 'daily',
  };
}
