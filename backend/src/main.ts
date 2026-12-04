import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.enableShutdownHooks();
app.useBodyParser('json', { limit: '3mb' });
const port = Number(process.env.PORT || 4000);
const host = process.env.API_HOST || (process.env.VERCEL ? undefined : '127.0.0.1');
await (host ? app.listen(port, host) : app.listen(port));

