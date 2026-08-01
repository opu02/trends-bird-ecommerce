
import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum AttributeType {
  DROPDOWN = 'DROPDOWN',
  RADIO = 'RADIO',
  CHECKBOX = 'CHECKBOX',
  COLOUR_SWATCH = 'COLOUR_SWATCH',
  IMAGE_SWATCH = 'IMAGE_SWATCH',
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

export class CreateAttributeDto {
  @IsString()
  name: string;

  @IsString()
  slug: string;

  @IsEnum(AttributeType)
  type: AttributeType;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAttributeValueDto)
  values?: CreateAttributeValueDto[];
}