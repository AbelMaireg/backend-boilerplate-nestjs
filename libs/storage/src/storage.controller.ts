import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { StorageService } from './storage.service.js';

@Controller('storage/files')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('file is required');

    return this.storageService.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  }

  @Get(':key')
  async download(
    @Param('key') key: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.storageService.download(key);
    res.set({ 'Content-Type': file.mimeType, 'Content-Length': file.size });
    return new StreamableFile(file.stream);
  }

  @Get(':key/link')
  async link(
    @Param('key') key: string,
    @Query('expiresIn') expiresIn?: string,
  ): Promise<{ url: string }> {
    const url = expiresIn
      ? await this.storageService.getExpiringLink(
          key,
          this.parseExpiresIn(expiresIn),
        )
      : await this.storageService.getLink(key);
    return { url };
  }

  @Get(':key/access')
  async access(
    @Param('key') key: string,
    @Query('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    if (!token || !this.storageService.verifyLocalAccessToken(key, token)) {
      throw new UnauthorizedException('invalid or expired link');
    }

    const file = await this.storageService.download(key);
    res.set({ 'Content-Type': file.mimeType, 'Content-Length': file.size });
    return new StreamableFile(file.stream);
  }

  private parseExpiresIn(value: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new BadRequestException('expiresIn must be a positive integer');
    }
    return parsed;
  }
}
