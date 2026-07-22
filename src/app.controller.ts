import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from 'auth/auth';
import { AppService } from './app.service.js';
import { RateLimit } from 'rate-limit/rate-limit';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @RateLimit({ points: 5, duration: 60 })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getMe(@CurrentUser() user: unknown) {
    return user;
  }
}
