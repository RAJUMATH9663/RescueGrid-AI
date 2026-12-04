import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.js';
import { makePlan, shortlist } from '../src/planner.js';
import { center, type Incident } from '../../shared/model.js';

const path = mkdtempSync(join(tmpdir(), 'rescuegrid-test-'));
const report = { title: 'Medical exercise', description: 'A simulated injury after a bicycle accident.', ...center };
let app: INestApplication;
let origin: string;

async function start() {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  origin = await app.getUrl() + '/api';
}
before(async () => {
  process.env.SQLITE_PATH = join(path, 'test.sqlite');
  delete process.env.GEMINI_API_KEY;
  await start();
});
after(async () => {
  if (app) await app.close();
  rmSync(path, { recursive: true, force: true });
});

function call(path: string, method = 'GET', payload?: unknown) {
  return fetch(origin + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
}

test('health and seed identify the simulation', async () => {
  assert.deepEqual(await (await call('/health')).json(), {
    status: 'ok', simulation: true, geminiConfigured: false,
  });
  const history: Incident[] = await (await call('/incidents')).json();
  assert.equal(history[0].id, 'demo-flood');
  assert.equal(history[0].status, 'Pending');
  assert.equal((await (await call('/resources')).json()).length, 7);
});

test('validation rejects invalid location, an image without consent and blank notes', async () => {
  assert.equal((await call('/incidents', 'POST', { ...report, lat: 100 })).status, 400);
  assert.equal((await call('/incidents', 'POST', {
    ...report, image: { mimeType: 'image/png', data: 'AAAA' },
  })).status, 400);
  assert.equal((await call('/incidents/demo-flood/decision', 'PATCH', {
    status: 'Approved', reviewer: 'Reviewer', note: ' ',
  })).status, 400);
});

test('report, competing approvals, and persistence across restart', async () => {
  const response = await call('/incidents', 'POST', report);
  assert.equal(response.status, 201);
  const item: Incident = await response.json();
  assert.equal(item.status, 'Pending');
  assert.equal(item.source, 'Demo rules');
  assert.equal(item.plan.kind, 'Medical');
  assert.equal(item.resources[0].id, 'A1');
  assert.ok(item.resources.every(unit => unit.available));
  const decision = { status: 'Approved', reviewer: 'Exercise lead', note: 'Checked simulation details.' };
  const route = '/incidents/' + item.id + '/decision';
  const results = await Promise.all([
    call(route, 'PATCH', decision), call(route, 'PATCH', { ...decision, status: 'Rejected' }),
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const reviewed: Incident = await results.find(result => result.ok)!.json();
  await app.close();
  await start();
  const history: Incident[] = await (await call('/incidents')).json();
  assert.deepEqual(history.find(entry => entry.id === item.id), reviewed);
  assert.equal(history.filter(entry => entry.id === 'demo-flood').length, 1);
});

test('rejection is recorded as a final decision', async () => {
  const response = await call('/incidents/demo-flood/decision', 'PATCH',
    { status: 'Rejected', reviewer: 'Exercise lead', note: 'Insufficient report detail.' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'Rejected');
});

test('resource shortlist excludes distant matches and sorts eligible resources by distance', () => {
  assert.deepEqual(shortlist({ lat: 0, lng: 0 }, 'Medical'), []);
  const options = shortlist(center, 'Flood');
  assert.equal(options.length, 3);
  assert.ok(options.every(unit => ['Shelter', 'Rescue team'].includes(unit.type)));
  assert.deepEqual(options.map(unit => unit.distance), options.map(unit => unit.distance).sort((a, b) => a - b));
});

test('Gemini REST request accepts valid structured output and falls back on provider failure or bad data', async () => {
  process.env.GEMINI_API_KEY = 'test-only';
  try {
    const plan = { kind: 'Medical', severity: 'Moderate', summary: 'Sample classification.', steps: ['Confirm the scenario.', 'Review resources.'] };
    const image = { mimeType: 'image/png', data: 'AAAA' };
    const result = await makePlan(report, image, async (url, options) => {
      assert.match(String(url), /:generateContent$/);
      assert.equal(new Headers(options?.headers).get('x-goog-api-key'), 'test-only');
      const body = JSON.parse(String(options?.body));
      assert.deepEqual(body.contents[0].parts[1].inlineData, image);
      assert.ok(body.generationConfig.responseFormat.text.schema);
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }] });
    });
    assert.deepEqual(result, { plan, source: 'Gemini' });
    assert.equal((await makePlan(report, undefined, async () => new Response('', { status: 429 }))).source, 'Demo fallback');
    assert.equal((await makePlan(report, undefined, async () => Response.json({ candidates: [] }))).source, 'Demo fallback');
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

