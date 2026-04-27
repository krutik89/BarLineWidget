# IOsense Widget — Combined Bar Line Chart

## Architecture
Follows local DataLayer + UILayer separation (Envelope.md / MiniEngine.md / Bindable.md).

- **Widget props**: `{ config: CombinedBarLineChartUIConfig, data: DataEntry[], onEvent }`
- **Envelope**: `{ _id, type, general, timeConfig?, uiConfig, dynamicBindingPathList }` — NO apiConfig
- **Data fetch**: single `POST resolveAndCompute` to `https://stagingsv.iosense.io/api/account/uns/resolveAndCompute`
- **Bindable fields**: `series[n].dataSource` — user types `{{iosense/plant1/.../sensor/daily}}`
- **Loading state**: `data.length === 0` → spinner skeleton
- **onEvent**: `TIME_CHANGE` → App.tsx updates `timeOverride` → re-resolve

## Status
- [x] types.ts — DataEntry, TimeConfig, CombinedBarLineChartUIConfig, DynamicBinding, envelope
- [x] api.ts — validateSSOToken + resolveAndCompute at STAGING_BASE
- [x] mini-engine.ts — resolve() → computeWindow → resolveAndCompute → DataEntry[]
- [x] CombinedBarLineChart.tsx — props: config/data/onEvent, getValue(), skeleton
- [x] CombinedBarLineChartConfiguration.tsx — buildDynamicBindingPathList scanner, {{topic}} inputs
- [x] App.tsx — DevHarness pattern, config={envelope.uiConfig}, data={data}
- [x] Dev server running on port 3000

## Usage
1. Open `http://localhost:3000/?token=<SSO_TOKEN>`
2. In Data tab → Series → **Data Source**: type `{{iosense/plant1/.../energy/daily}}`
3. Add a second series (line type) with a different UNS topic
4. Widget resolves both topics via single resolveAndCompute call and renders bar+line chart
5. Preset buttons (Today / L7D / L30D / MTD) and periodicity switcher emit TIME_CHANGE

## Key Rules (from local .md skills)
- No fetch() inside widget — mini-engine only
- No apiConfig in envelope
- dynamicBindingPathList entries: `{ key: "series[0].dataSource", topic: "iosense/..." }` (no braces on topic)
- getValue(key, config, data) for all bindable reads
- setData([]) NOT called between config changes
