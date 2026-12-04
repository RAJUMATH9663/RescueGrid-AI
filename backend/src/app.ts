import 'reflect-metadata';
import { Body, Controller, Get, Inject, Module, Param, Patch, Post } from '@nestjs/common';
import { resources } from './planner.js';
import { IncidentStore } from './store.js';

@Controller('api')
class ApiController {
  constructor(@Inject(IncidentStore) private readonly incidents: IncidentStore) {}

  @Get('health') health() {
    return { status: 'ok', simulation: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) };
  }
  @Get('resources') listResources() { return resources; }
  @Get('incidents') history() { return this.incidents.history(); }
  @Post('incidents') create(@Body() input: unknown) { return this.incidents.create(input); }

  @Patch('incidents/:id/decision')
  decide(@Param('id') id: string, @Body() input: unknown) {
    return this.incidents.decide(id, input);
  }
}

@Module({ controllers: [ApiController], providers: [IncidentStore] })
export class AppModule {}

