const { spawn } = require('node:child_process');
const fs = require('node:fs');

const log = fs.createWriteStream('test-results.txt');

process.env.ELECTRON_EXTRA_LAUNCH_ARGS = '--mute-audio';

const child = spawn(
  process.execPath,
  [process.env.npm_execpath, 'run', 'test:e2e'],
  { stdio: ['inherit', 'pipe', 'pipe'] }
);

child.stdout.on('data', data => {
  process.stdout.write(data);
  log.write(data);
});

child.stderr.on('data', data => {
  process.stderr.write(data);
  log.write(data);
});

child.on('close', code => {
  log.end();
  process.exitCode = code ?? 1;
});
