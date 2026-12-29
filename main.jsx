import React from 'react';
import { createRoot } from 'react-dom/client';
import CardSwipersShowcase from './CardSwipersShowcase.jsx';
import './styles.css';

class StartupErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', background: '#000', color: '#fff', padding: '48px 20px', fontFamily: 'Inter, sans-serif' }}>
        <h1 style={{ fontSize: 20, fontWeight: 800 }}>Card Portfolio is temporarily unavailable</h1>
        <pre style={{ marginTop: 16, whiteSpace: 'pre-wrap', fontSize: 12, color: '#FCA5A5' }}>
          Please reload the CardSwipers showcase or visit the privacy page for more information.
        </pre>
        <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 20, padding: '12px 18px', borderRadius: 12, background: '#E11D48', color: '#fff', fontWeight: 700, border: 0 }}>
          Reload
        </button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CardSwipersShowcase />
  </React.StrictMode>
);
