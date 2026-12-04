import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { center, type Incident, type Report } from '../../shared/model.js';
import { demoPlan, makePlan, shortlist } from './planner.js';

const imageSchema = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  data: z.string().min(4).max(2_800_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .refine(value => value.length % 4 === 0 && Buffer.byteLength(value, 'base64') <= 2 * 1024 * 1024),
});

const reportSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(2000),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  image: imageSchema.optional(),
  consentToSendImage: z.boolean().optional(),
}).refine(report => !report.image || report.consentToSendImage === true,
  { message: 'Confirm that the sample image may be sent to Gemini.' });

const decisionSchema = z.object({
  status: z.enum(['Approved', 'Rejected']),
  reviewer: z.string().trim().min(2).max(60),
  note: z.string().trim().min(2).max(500),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map(issue => {
      return [issue.path.join('.'), issue.message].filter(Boolean).join(' — ');
    }));
  }
  return result.data;
}

@Injectable()
export class IncidentStore {
  private readonly db: DatabaseSync;

  constructor() {
    const file = process.env.SQLITE_PATH || (process.env.VERCEL ? '/tmp/rescuegrid.sqlite' : resolve('data', 'rescuegrid.sqlite'));
    if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
    this.db = new DatabaseSync(file, { timeout: 5000 });
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY, created_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('Pending','Approved','Rejected')),
        payload TEXT NOT NULL
      );
    `);
    const seed: Report = {
      title: 'Flood exercise near Kurla',
      description: 'Simulated waterlogging at a low-lying crossing. Multiple fictional residents report being stranded.',
      ...center,
    };
    const plan = demoPlan(seed);
    this.save({
      ...seed, id: 'demo-flood', createdAt: new Date().toISOString(),
      status: 'Pending', plan, source: 'Demo rules', resources: shortlist(seed, plan.kind),
    });
  }

  onModuleDestroy() { this.db.close(); }

  private save(incident: Incident) {
    this.db.prepare('INSERT INTO incidents VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
      .run(incident.id, incident.createdAt, incident.status, JSON.stringify(incident));
    return incident;
  }

  history(): Incident[] {
    return this.db.prepare('SELECT payload FROM incidents ORDER BY created_at DESC, rowid DESC LIMIT 100')
      .all().map(row => JSON.parse(String(row.payload)));
  }

  async create(input: unknown) {
    const { image, title, description, lat, lng } = parse(reportSchema, input);
    const report = { title, description, lat, lng };
    const result = await makePlan(report, image);
    return this.save({
      ...report, ...result, status: 'Pending', id: randomUUID(),
      createdAt: new Date().toISOString(), resources: shortlist(report, result.plan.kind),
    });
  }

  decide(id: string, input: unknown) {
    const { status, reviewer, note } = parse(decisionSchema, input);
    const row = this.db.prepare('SELECT payload FROM incidents WHERE id = ?').get(id);
    if (!row) throw new NotFoundException('Incident was not found.');
    const incident: Incident = {
      ...JSON.parse(String(row.payload)), status, decision: { reviewer, note, at: new Date().toISOString() },
    };
    const result = this.db.prepare("UPDATE incidents SET status = ?, payload = ? WHERE id = ? AND status = 'Pending'")
      .run(status, JSON.stringify(incident), id);
    if (!result.changes) throw new ConflictException('This incident already has a final decision.');
    return incident;
  }
}

