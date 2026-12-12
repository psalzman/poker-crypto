// tests/tor-config.test.js
import { describe, test, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(import.meta.dirname, '..');

describe('Tor hidden service configuration', () => {
  test('torrc exists', () => {
    expect(existsSync(resolve(ROOT, 'torrc'))).toBe(true);
  });

  test('torrc has HiddenServiceDir directive', () => {
    const content = readFileSync(resolve(ROOT, 'torrc'), 'utf8');
    expect(content).toMatch(/HiddenServiceDir\s+\/var\/lib\/tor\/hidden_service\//);
  });

  test('torrc has HiddenServicePort directive', () => {
    const content = readFileSync(resolve(ROOT, 'torrc'), 'utf8');
    expect(content).toMatch(/HiddenServicePort\s+80\s+node:3000/);
  });

  test('docker-compose.yml has tor service', () => {
    const content = readFileSync(resolve(ROOT, 'docker-compose.yml'), 'utf8');
    expect(content).toMatch(/tor:/);
    expect(content).toMatch(/docker\.io\/osrfoundation\/tor/);
  });

  test('tor service mounts torrc and tor-data volume', () => {
    const content = readFileSync(resolve(ROOT, 'docker-compose.yml'), 'utf8');
    expect(content).toMatch(/\.\/torrc:\/etc\/tor\/torrc/);
    expect(content).toMatch(/tor_data:\/var\/lib\/tor/);
  });

  test('tor service depends on node', () => {
    const content = readFileSync(resolve(ROOT, 'docker-compose.yml'), 'utf8');
    // Find the tor service block and check it depends on node
    const torBlock = content.match(/tor:\n[\s\S]*?(?=\n  \w|\nvolumes:|$)/);
    expect(torBlock).toBeTruthy();
    expect(torBlock[0]).toMatch(/depends_on:[\s\S]*?-\s*node/);
  });

  test('tor_data volume is declared', () => {
    const content = readFileSync(resolve(ROOT, 'docker-compose.yml'), 'utf8');
    expect(content).toMatch(/volumes:\n[\s\S]*tor_data/);
  });
});

