import { ApiProperty } from '@nestjs/swagger';

export class LinkResponse {
  @ApiProperty({
    description:
      'A shareable URL for the file. For the local driver this is signed and self-verifying; for the S3 driver this is a presigned object URL.',
  })
  url!: string;
}
