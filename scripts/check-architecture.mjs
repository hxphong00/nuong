import { scanProject } from './architecture/checker.mjs';
const problems = scanProject();
for (const problem of problems)
  console.error(`${problem.file}:${problem.line} [${problem.code}] ${problem.message}`);
if (problems.length) {
  console.error(`Architecture gate failed: ${problems.length} violation(s).`);
  process.exitCode = 1;
} else console.log('Architecture gate passed: API and web production imports respect boundaries.');
