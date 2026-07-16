import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PageOptionsDto } from './page-options.dto.js';

export class QueryDto extends PageOptionsDto {
  @ApiPropertyOptional({ description: 'Free-text search term.' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Field name to sort by.' })
  @IsOptional()
  @IsString()
  sortBy?: string;
}
