import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@Injectable()
export class BrandService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateBrandDto) {
    const existingName = await this.prisma.brand.findUnique({
      where: { name: dto.name },
    });
    if (existingName) {
      throw new ConflictException(`Brand '${dto.name}' already exists`);
    }

    const existingSlug = await this.prisma.brand.findUnique({
      where: { slug: dto.slug },
    });
    if (existingSlug) {
      throw new ConflictException(`Slug '${dto.slug}' already exists`);
    }

    return this.prisma.brand.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        logoId: dto.logoId,
        status: dto.status ?? true,
        description: dto.description,
      },
      include: { logo: true },
    });
  }

  async findAll(search?: string, status?: boolean, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }
    if (status !== undefined) {
      where.status = status;
    }

    const [brands, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        include: { logo: true },
        skip,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      this.prisma.brand.count({ where }),
    ]);

    return {
      data: brands,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      include: { logo: true },
    });
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async update(id: number, dto: UpdateBrandDto) {
    await this.findOne(id);

    if (dto.name) {
      const existing = await this.prisma.brand.findUnique({
        where: { name: dto.name },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Brand '${dto.name}' already exists`);
      }
    }

    if (dto.slug) {
      const existing = await this.prisma.brand.findUnique({
        where: { slug: dto.slug },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Slug '${dto.slug}' already exists`);
      }
    }

    return this.prisma.brand.update({
      where: { id },
      data: dto,
      include: { logo: true },
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    const productCount = await this.prisma.product.count({
      where: { brandId: id },
    });

    if (productCount > 0) {
      throw new BadRequestException(
        `Cannot delete brand: ${productCount} product(s) still reference it`,
      );
    }

    await this.prisma.brand.delete({ where: { id } });
    return { message: 'Brand deleted successfully' };
  }
}