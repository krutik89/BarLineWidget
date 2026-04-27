export interface DataEntry {
  key: string;
  value: unknown;
}

export interface Duration {
  id: string;
  label?: string;
  x?: number;
  xPeriod: string; // "minute" | "hour" | "day" | "week" | "month" | "year"
}

export interface TimeConfig {
  timezone: string;
  type: 'local' | 'fixed' | string;
  startTime: number | null;
  endTime: number | null;
  defaultDuration: string;
  allDurations: Duration[];
  defaultPeriodicity: 'minute' | 'hourly' | 'daily' | 'weekly' | 'monthly';
}

export interface PlotLineConfig {
  id: string;
  value: number | string; // number for hardcoded, "{{topic}}" for UNS binding
  color: string;
  label: string;
  axis: 0 | 1; // 0 = left y-axis, 1 = right y-axis
}

export interface SeriesUIConfig {
  _id: string;
  name: string;
  type: 'bar' | 'line';
  color: string;
  yAxis: 0 | 1;
  dataSource: string; // "{{iosense/plant1/.../sensor/daily}}" — bindable via UNS topic
}

export interface CombinedBarLineChartUIConfig {
  title: string;
  series: SeriesUIConfig[];
  plotLines: PlotLineConfig[];
  axes: {
    xAxis: { title: string };
    yAxis: Array<{ title: string; opposite: boolean }>;
  };
  style: {
    card: { wrapInCard: boolean };
    chart: { fontSize: number; fontColor: string };
    legend: { show: boolean };
    others: { gridLineColor: string };
  };
}

export interface DynamicBinding {
  key: string;   // dot-path into uiConfig, bracket notation for arrays: series[0].dataSource
  topic: string; // UNS topic WITHOUT {{ }} braces
}

export interface CombinedBarLineChartEnvelope {
  _id: string;
  type: string;
  general: { title: string };
  timeConfig?: TimeConfig;
  uiConfig: CombinedBarLineChartUIConfig;
  dynamicBindingPathList: DynamicBinding[];
}

export type WidgetEvent =
  | { type: 'TIME_CHANGE'; payload: { startTime: string; endTime: string; periodicity: string } }
  | { type: 'FILTER_CHANGE'; payload: Record<string, unknown> };

export interface MiniEngineCtx {
  authentication: string;
  override?: { startTime: number; endTime: number; periodicity?: string };
}

export interface MiniEngineResult {
  config: CombinedBarLineChartUIConfig;
  data: DataEntry[];
}
