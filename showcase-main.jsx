import React from 'react';
import { createRoot } from 'react-dom/client';
import CardSwipersShowcase from './CardSwipersShowcase.jsx';
import './styles.css';

document.title = 'Card Portfolio Tracker | CardSwipers';
createRoot(document.getElementById('root')).render(<React.StrictMode><CardSwipersShowcase /></React.StrictMode>);