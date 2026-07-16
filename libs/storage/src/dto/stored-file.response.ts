import { ApiProperty } from '@nestjs/swagger';

export class StoredFileResponse {
  @ApiProperty({
    description:
      'Storage key the file was saved under (a cuid2 id plus its original extension), used to download it or request a link.',
  })
  key!: string;

  @ApiProperty({
    description: 'Original filename supplied by the client at upload time.',
  })
  originalName!: string;

  @ApiProperty({ description: 'MIME type detected by multer from the upload.' })
  mimeType!: string;

  @ApiProperty({ description: 'File size in bytes.' })
  size!: number;
}
