import React, { useEffect, useState } from 'react';
import { CombinedBarLineChart } from './components/CombinedBarLineChart/CombinedBarLineChart';
import { CombinedBarLineChartConfiguration } from './components/CombinedBarLineChartConfiguration/CombinedBarLineChartConfiguration';
import { CombinedBarLineChartEnvelope, DataEntry, WidgetEvent } from './iosense-sdk/types';
import { validateSSOToken } from './iosense-sdk/api';
import { resolve } from './iosense-sdk/mini-engine';
import './App.css';

export default function App() {
  const [auth, setAuth] = useState<string>(localStorage.getItem('bearer_token') ?? '');
  const [envelope, setEnvelope] = useState<CombinedBarLineChartEnvelope | undefined>(undefined);
  const [data, setData] = useState<DataEntry[]>([]);
  const [timeOverride, setTimeOverride] = useState<{ startTime: number; endTime: number; periodicity?: string } | undefined>(
    undefined,
  );

  // Exchange SSO token from ?token= URL param on first load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoToken = params.get('token');
    if (ssoToken && !auth) {
      validateSSOToken(ssoToken).then((jwt) => {
        if (jwt) {
          localStorage.setItem('bearer_token', jwt);
          setAuth(jwt);
        }
      });
    }
  }, []);

  // Re-resolve whenever envelope, auth, or timeOverride changes.
  // setData([]) is NOT called here — widget holds last resolved data while re-fetching.
  useEffect(() => {
    if (!envelope || !auth) return;
    console.log('[App] resolving envelope:', envelope.dynamicBindingPathList);
    resolve(envelope, { authentication: auth, override: timeOverride }).then(({ data: resolved }) => {
      console.log('[App] resolved data:', resolved);
      setData(resolved);
    });
  }, [envelope, auth, timeOverride]);

  const handleEvent = (event: WidgetEvent) => {
    console.log('[Widget Event]', event);
    if (event.type === 'TIME_CHANGE') {
      setTimeOverride({
        startTime: parseInt(event.payload.startTime, 10),
        endTime: parseInt(event.payload.endTime, 10),
        periodicity: event.payload.periodicity,
      });
    }
  };

  return (
    <div className="app">
      <div className="app__config">
        {!auth && (
          <div className="app__auth-hint BodySmallRegular">
            Append <code>?token=&lt;SSO_TOKEN&gt;</code> to authenticate.
          </div>
        )}
        <CombinedBarLineChartConfiguration
          envelope={envelope}
          authentication={auth}
          onChange={(env) => {
            setEnvelope(env);
            setTimeOverride(undefined);
          }}
        />
      </div>
      <div className="app__widget">
        {envelope ? (
          <CombinedBarLineChart
            config={envelope.uiConfig}
            data={data}
            onEvent={handleEvent}
          />
        ) : (
          <div className="cblc-widget cblc-widget--empty">
            <span className="BodyMediumRegular" style={{ color: 'var(--text-default-secondary)' }}>
              Configure the widget to preview it.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
