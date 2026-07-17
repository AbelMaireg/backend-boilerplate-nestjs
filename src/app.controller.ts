import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from 'auth/auth';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getMe(@CurrentUser() user: unknown) {
    return user;
  }
}
