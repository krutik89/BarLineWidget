import { createRoot, Root } from 'react-dom/client';
import React from 'react';
import '@faclon-labs/design-sdk/styles.css';
import { CombinedBarLineChartConfiguration } from './CombinedBarLineChartConfiguration';

const roots = new Map<string, Root>();

function mount(containerId: string, props: unknown) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.setAttribute('data-zone-ignore', '');
  if (roots.has(containerId)) {
    roots.get(containerId)!.unmount();
    roots.delete(containerId);
  }
  const root = createRoot(container);
  roots.set(containerId, root);
  root.render(React.createElement(CombinedBarLineChartConfiguration, props as never));
}

function update(containerId: string, props: unknown) {
  const root = roots.get(containerId);
  if (!root) return;
  root.render(React.createElement(CombinedBarLineChartConfiguration, props as never));
}

function unmount(containerId: string) {
  const root = roots.get(containerId);
  if (!root) return;
  root.unmount();
  roots.delete(containerId);
}

(window as unknown as Record<string, unknown>).ReactWidgets =
  (window as unknown as Record<string, unknown>).ReactWidgets ?? {};
(window as unknown as Record<string, Record<string, unknown>>).ReactWidgets[
  'CombinedBarLineChartConfiguration'
] = { mount, update, unmount };
