// Shared launcher for cold loads and the local HTTP checks. Port 0 lets the
// kernel choose a free port without a race between probing and binding.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function startServer() {
  const child = spawn('swift', ['serve.swift', '0'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Timed out starting serve.swift'));
    }, 60000);
    child.once('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', code => {
      clearTimeout(timeout);
      reject(new Error(`serve.swift exited before startup (${code})`));
    });
    let output = '';
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/Serving on (http:\/\/127\.0\.0\.1:\d+\/)/);
      if (match) {
        clearTimeout(timeout);
        resolve({ child, url: match[1] });
      }
    });
  });
}
