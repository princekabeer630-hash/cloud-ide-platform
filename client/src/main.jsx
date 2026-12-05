import './index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  if (
    reason === 'Canceled' ||
    reason?.name === 'Canceled' ||
    reason?.message === 'Canceled'
  ) {
    event.preventDefault();
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);