import React from 'react';

export default class BankrollStartupBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="br-startup" role="alert"><h1>Portfolio could not start</h1><p>Your saved portfolio has not been erased. Reopen the app or try reloading.</p><button className="br-primary" onClick={() => window.location.reload()}>Reload</button></main>;
  }
}