import { Test } from '@nestjs/testing';
import { ConfigService } from 'config/config';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('should be defined', async () => {
    const module = await Test.createTestingModule({
      providers: [
        PrismaService,
        {
          provide: ConfigService,
          useValue: {
            get: () => 'postgresql://user:pass@localhost:5432/test',
          },
        },
      ],
    }).compile();

    expect(module.get(PrismaService)).toBeDefined();
  });
});
