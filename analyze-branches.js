const fs = require('fs');
const lines = fs.readFileSync('coverage/lingua-code/lcov.info', 'utf8').split('\n');
const files = {};
let currentFile = null;
for (const line of lines) {
  if (line.startsWith('SF:')) {
    currentFile = line.slice(3);
    files[currentFile] = { branchesFound: 0, branchesExecuted: 0 };
  } else if (line.startsWith('BRF:')) {
    if (currentFile) {
      files[currentFile].branchesFound = parseInt(line.slice(4));
    }
  } else if (line.startsWith('BRH:')) {
    if (currentFile) {
      files[currentFile].branchesExecuted = parseInt(line.slice(4));
    }
  }
}
const sorted = Object.entries(files)
  .map(([file, data]) => ({
    file,
    coverage: data.branchesFound > 0 ? (data.branchesExecuted / data.branchesFound * 100) : 100,
    ...data
  }))
  .filter(d => d.coverage >= 75 && d.coverage < 100 && d.branchesFound <= 20)
  .sort((a, b) => a.coverage - b.coverage)
  .slice(0, 15);

console.log('Files with 75-99% branch coverage (20 branches or less):');
for (const d of sorted) {
  const uncovered = d.branchesFound - d.branchesExecuted;
  console.log(`${d.coverage.toFixed(1)}%  ${d.file} (${d.branchesExecuted}/${d.branchesFound}) - uncovered: ${uncovered}`);
}
