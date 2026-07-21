import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { CommonService } from './common.service.js';
import { AllExceptionsFilter } from './errors/all-exceptions.filter.js';
import { validationExceptionFactory } from './errors/validation-exception.factory.js';

@Module({
  providers: [
    CommonService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        // Required by the pagination DTOs: without it @Type coercion and defaults never run.
        transform: true,
        // Strip properties with no decorator rather than rejecting them - a stray query param
        // should not fail an otherwise valid request. Switch to forbidNonWhitelisted if you want
        // unknown fields to be a 400.
        whitelist: true,
        exceptionFactory: validationExceptionFactory,
      }),
    },
  ],
  exports: [CommonService],
})
export class CommonModule {}
