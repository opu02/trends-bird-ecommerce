
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { UpdateAttributeDto, UpdateAttributeValueDto, CreateAttributeValueDto } from './dto/update-attribute.dto';

@Injectable()
export class AttributeService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateAttributeDto) {
    const existing = await this.prisma.attribute.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new ConflictException(`Attribute '${dto.name}' already exists`);
    }

    return this.prisma.attribute.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        type: dto.type,
        values: dto.values
          ? { create: dto.values }
          : undefined,
      },
      include: { values: true },
    });
  }

  async findAll(search?: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const where = search
      ? { name: { contains: search, mode: 'insensitive' as const } }
      : {};

    const [attributes, total] = await Promise.all([
      this.prisma.attribute.findMany({
        where,
        include: { values: true },
        skip,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      this.prisma.attribute.count({ where }),
    ]);

    return {
      data: attributes,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const attribute = await this.prisma.attribute.findUnique({
      where: { id },
      include: { values: true },
    });
    if (!attribute) throw new NotFoundException('Attribute not found');
    return attribute;
  }

  async update(id: number, dto: UpdateAttributeDto) {
    await this.findOne(id);
    return this.prisma.attribute.update({
      where: { id },
      data: dto,
      include: { values: true },
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    const usedInVariant = await this.prisma.variantAttributeValue.findFirst({
      where: { attributeValue: { attributeId: id } },
    });

    if (usedInVariant) {
      throw new BadRequestException(
        'Cannot delete attribute: it is used by product variants',
      );
    }

    await this.prisma.attribute.delete({ where: { id } });
    return { message: 'Attribute deleted successfully' };
  }

  async addValue(attributeId: number, dto: CreateAttributeValueDto) {
    await this.findOne(attributeId);

    const existing = await this.prisma.attributeValue.findUnique({
      where: { slug_attributeId: { slug: dto.slug, attributeId } },
    });
    if (existing) {
      throw new ConflictException('Value with this slug already exists for this attribute');
    }

    return this.prisma.attributeValue.create({
      data: { ...dto, attributeId },
    });
  }

  async updateValue(attributeId: number, valueId: number, dto: UpdateAttributeValueDto) {
    const value = await this.prisma.attributeValue.findFirst({
      where: { id: valueId, attributeId },
    });
    if (!value) throw new NotFoundException('Attribute value not found');

    return this.prisma.attributeValue.update({
      where: { id: valueId },
      data: dto,
    });
  }

  async removeValue(attributeId: number, valueId: number) {
    const value = await this.prisma.attributeValue.findFirst({
      where: { id: valueId, attributeId },
    });
    if (!value) throw new NotFoundException('Attribute value not found');

    const usedInVariant = await this.prisma.variantAttributeValue.findFirst({
      where: { attributeValueId: valueId },
    });
    if (usedInVariant) {
      throw new BadRequestException(
        'Cannot delete value: it is used by product variants',
      );
    }

    await this.prisma.attributeValue.delete({ where: { id: valueId } });
    return { message: 'Attribute value deleted successfully' };
  }
}