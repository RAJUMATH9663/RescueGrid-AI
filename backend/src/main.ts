import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.enableShutdownHooks();
app.useBodyParser('json', { limit: '3mb' });
await app.listen(Number(process.env.PORT || 4000), process.env.API_HOST || '127.0.0.1');

