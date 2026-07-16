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
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { LinkResponse } from './dto/link.response.js';
import { StoredFileResponse } from './dto/stored-file.response.js';
import { StorageService } from './storage.service.js';

@ApiTags('storage')
@Controller('storage/files')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary: 'Upload a file',
    description:
      'Stores the uploaded file under a generated cuid2 key (the original filename is discarded). Validated by multer against the configured max size and allowed MIME types.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkResponse({ description: 'File stored.', type: StoredFileResponse })
  @ApiBadRequestResponse({
    description: 'Missing file, oversized file, or disallowed MIME type.',
  })
  async upload(
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<StoredFileResponse> {
    if (!file) throw new BadRequestException('file is required');

    return this.storageService.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  }

  @Get(':key')
  @ApiOperation({
    summary: 'Download a file',
    description: 'Streams the file contents for the given storage key.',
  })
  @ApiParam({ name: 'key', description: 'Storage key returned by upload.' })
  @ApiOkResponse({ description: 'File contents streamed in the response.' })
  @ApiNotFoundResponse({ description: 'No file exists for this key.' })
  async download(
    @Param('key') key: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.storageService.download(key);
    res.set({ 'Content-Type': file.mimeType, 'Content-Length': file.size });
    return new StreamableFile(file.stream);
  }

  @Get(':key/link')
  @ApiOperation({
    summary: 'Get a shareable link',
    description:
      'Returns a URL for the file. Without expiresIn, the link uses the configured default lifetime; with expiresIn, it is valid for that many seconds.',
  })
  @ApiParam({ name: 'key', description: 'Storage key returned by upload.' })
  @ApiQuery({
    name: 'expiresIn',
    required: false,
    description: 'Link lifetime in seconds.',
    type: Number,
  })
  @ApiOkResponse({ description: 'Link generated.', type: LinkResponse })
  @ApiBadRequestResponse({
    description: 'expiresIn is not a positive integer.',
  })
  async link(
    @Param('key') key: string,
    @Query('expiresIn') expiresIn?: string,
  ): Promise<LinkResponse> {
    const url = expiresIn
      ? await this.storageService.getExpiringLink(
          key,
          this.parseExpiresIn(expiresIn),
        )
      : await this.storageService.getLink(key);
    return { url };
  }

  @Get(':key/access')
  @ApiOperation({
    summary: 'Access a signed local-storage link',
    description:
      'Public endpoint used by links generated for the local driver: verifies the signed token and streams the file. Not used for the S3 driver, whose links point directly at S3.',
  })
  @ApiParam({ name: 'key', description: 'Storage key returned by upload.' })
  @ApiQuery({
    name: 'token',
    required: true,
    description: 'Signature produced when the link was generated.',
  })
  @ApiOkResponse({ description: 'File contents streamed in the response.' })
  @ApiUnauthorizedResponse({
    description: 'Token missing, invalid, or expired.',
  })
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
