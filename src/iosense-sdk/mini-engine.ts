import { CombinedBarLineChartEnvelope, Duration, MiniEngineCtx, MiniEngineResult } from './types';
import { resolveAndCompute } from './api';

function computePresetStart(dur: Duration, now: number): number {
  const msPerUnit: Record<string, number> = {
    minute: 60_000,
    hour: 3_600_000,
    day: 86_400_000,
    week: 604_800_000,
    month: 2_592_000_000,
    year: 31_536_000_000,
  };
  return now - (dur.x ?? 1) * (msPerUnit[dur.xPeriod] ?? 86_400_000);
}

function computeWindow(
  envelope: CombinedBarLineChartEnvelope,
  override?: MiniEngineCtx['override'],
): { startTime: number; endTime: number; periodicity?: string } {
  if (override) return { startTime: override.startTime, endTime: override.endTime, periodicity: override.periodicity };

  const { timeConfig } = envelope;
  if (!timeConfig) return { startTime: Date.now() - 86_400_000, endTime: Date.now() };

  if (timeConfig.type === 'fixed' && timeConfig.startTime && timeConfig.endTime) {
    return { startTime: timeConfig.startTime, endTime: timeConfig.endTime };
  }

  const now = Date.now();
  const dur = timeConfig.allDurations?.find((d) => d.id === timeConfig.defaultDuration);
  if (dur) return { startTime: computePresetStart(dur, now), endTime: now };

  return { startTime: now - 86_400_000, endTime: now };
}

export async function resolve(
  envelope: CombinedBarLineChartEnvelope,
  ctx: MiniEngineCtx,
): Promise<MiniEngineResult> {
  const { startTime, endTime, periodicity } = computeWindow(envelope, ctx.override);
  const bindings = envelope.dynamicBindingPathList ?? [];

  if (bindings.length === 0) return { config: envelope.uiConfig, data: [] };

  try {
    const items = await resolveAndCompute(
      ctx.authentication,
      bindings.map(({ key, topic }) => ({ key, topic })),
      startTime,
      endTime,
      periodicity,
    );
    const data = items.map((item) => ({ key: item.key, value: item.value }));
    return { config: envelope.uiConfig, data };
  } catch {
    return { config: envelope.uiConfig, data: [] };
  }
}
