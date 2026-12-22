import React from 'react';
import { createRoot } from 'react-dom/client';
import { PrivacyContent } from './ComplianceDisclosures.jsx';

createRoot(document.getElementById('root')).render(<main className="cs-privacy-page"><a className="cs-privacy-back" href="/">Back to app</a><PrivacyContent /></main>);