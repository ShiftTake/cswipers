import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isCsBankroll = mode === 'csbankroll';

  return {
    plugins: mode === 'landing' ? [{
      name: 'card-swipers-showcase-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html.replace('/main.jsx', '/showcase-main.jsx').replace('<body ', '<body class="cs-showcase" ');
        }
      }
    }] : isCsBankroll ? [{
      name: 'csbankroll-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html.replace('/main.jsx', '/bankroll-main.jsx')
            .replace('<title>Card Portfolio Tracker | CardSwipers</title>', '<title>CSBankroll</title>')
            .replace(/\s*<link\b[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>/g, '');
        }
      }
    }] : [],
    define: {
      'process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY': JSON.stringify(env.REACT_APP_STRIPE_PUBLISHABLE_KEY || '')
    },
    build: {
      ...(mode === 'csbankroll' ? { target: 'safari16', cssTarget: 'safari16', manifest: true } : {}),
      outDir: mode === 'csbankroll' ? 'dist-csbankroll' : 'dist',
      rollupOptions: {
        input: mode === 'landing' ? {
          main: resolve(__dirname, 'index.html'),
          terms: resolve(__dirname, 'terms.html'),
          privacy: resolve(__dirname, 'privacy.html')
        } : isCsBankroll ? { main: resolve(__dirname, 'index.html'), privacy: resolve(__dirname, 'privacy.html') } : {
          main: resolve(__dirname, 'index.html'),
          admin: resolve(__dirname, 'admin.html'),
          adminmanagement: resolve(__dirname, 'adminmanagement.html'),
          terms: resolve(__dirname, 'terms.html'),
          privacy: resolve(__dirname, 'privacy.html')
        }
      }
    }
  };
});