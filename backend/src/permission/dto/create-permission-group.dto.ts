
import { IsString, IsOptional, IsArray, IsBoolean } from 'class-validator';

export class CreatePermissionGroupDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  actions: string[];

  @IsOptional()
  @IsString()
  customAction?: string;
}