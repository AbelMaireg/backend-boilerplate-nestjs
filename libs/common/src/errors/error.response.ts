import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ErrorBody {
  @ApiProperty({
    description:
      'Stable machine-readable identifier. Switch on this, not on the message.',
    example: 'RESOURCE_NOT_FOUND',
  })
  readonly code: string;

  @ApiProperty({ description: 'Human-readable summary. Wording may change.' })
  readonly message: string;

  @ApiPropertyOptional({
    description:
      'Error-specific payload - for VALIDATION_FAILED, the list of offending fields.',
  })
  readonly details?: unknown;

  @ApiProperty({
    description:
      'Correlates with the `request_id` on the log line for this request. Quote it in bug reports.',
  })
  readonly requestId: string;
}

/** The single response shape for every failure, whatever raised it. */
export class ErrorResponse {
  @ApiProperty({ type: ErrorBody })
  readonly error: ErrorBody;
}
