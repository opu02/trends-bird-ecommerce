
import {
  IsString,
  IsOptional,
  IsEnum,
} from 'class-validator';
import { AttributeType } from './create-attribute.dto';

export class UpdateAttributeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsEnum(AttributeType)
  type?: AttributeType;
}

export class CreateAttributeValueDto {
  @IsString()
  value: string;

  @IsString()
  slug: string;

  @IsOptional()
  @IsString()
  referenceValue?: string;

  @IsOptional()
  mediaId?: number;
}

export class UpdateAttributeValueDto {
  @IsOptional()
  @IsString()
  value?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  referenceValue?: string;

  @IsOptional()
  mediaId?: number;
}