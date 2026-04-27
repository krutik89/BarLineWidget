import React from 'react';
import { createRoot } from 'react-dom/client';
import '@faclon-labs/design-sdk/styles.css';
import App from './App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
