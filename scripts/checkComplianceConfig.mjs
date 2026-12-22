import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { auditComplianceEnvironment } from '../complianceConfig.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const mode = process.argv[2] || 'production';
const result = auditComplianceEnvironment({ ...loadEnv(mode, root, ''), ...process.env });
for (const error of result.errors) console.error(`BLOCKER: ${error}`);
for (const note of result.needsReview) console.warn(`MANUAL REVIEW: ${note}`);
if (result.errors.length) process.exitCode = 1;
else console.log('Code configuration checks passed. Cloud and legal items above remain unverified.');