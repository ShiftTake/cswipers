import React from 'react';
import { createRoot } from 'react-dom/client';
import BankrollAccounts from './BankrollAccounts.jsx';
import BankrollStartupBoundary from './BankrollStartupBoundary.jsx';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';

document.title = 'CSBankroll';
createRoot(document.getElementById('root')).render(<React.StrictMode><BankrollStartupBoundary><BankrollAccounts /></BankrollStartupBoundary></React.StrictMode>);