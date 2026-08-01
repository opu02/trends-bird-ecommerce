
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoryService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateCategoryDto) {
    const existing = await this.prisma.category.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException(`Slug '${dto.slug}' already exists`);
    }

    if (dto.parentId) {
      const parent = await this.prisma.category.findUnique({
        where: { id: dto.parentId },
      });
      if (!parent) throw new NotFoundException('Parent category not found');
    }

    return this.prisma.category.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description,
        imageId: dto.imageId,
        parentId: dto.parentId,
        active: dto.active ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
      include: { image: true, parent: true },
    });
  }

  async findTree() {
    const all = await this.prisma.category.findMany({
      include: { image: true },
      orderBy: { sortOrder: 'asc' },
    });

    const map = new Map<number, any>();
    all.forEach((cat) => map.set(cat.id, { ...cat, children: [] }));

    const roots: any[] = [];
    map.forEach((cat) => {
      if (cat.parentId) {
        const parent = map.get(cat.parentId);
        if (parent) parent.children.push(cat);
      } else {
        roots.push(cat);
      }
    });

    return roots;
  }

  async findAll(search?: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const where = search
      ? { name: { contains: search, mode: 'insensitive' as const } }
      : {};

    const [categories, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        include: { image: true, parent: true },
        skip,
        take: limit,
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.category.count({ where }),
    ]);

    return {
      data: categories,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { image: true, parent: true, children: true },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async update(id: number, dto: UpdateCategoryDto) {
    await this.findOne(id);

    if (dto.slug) {
      const existing = await this.prisma.category.findUnique({
        where: { slug: dto.slug },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Slug '${dto.slug}' already exists`);
      }
    }

    // Cycle detection
    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new BadRequestException('A category cannot be its own parent');
      }
      await this.checkCycle(id, dto.parentId);
    }

    return this.prisma.category.update({
      where: { id },
      data: dto,
      include: { image: true, parent: true },
    });
  }

  async remove(id: number) {
    const category = await this.findOne(id);

    if (category.children.length > 0) {
      throw new BadRequestException(
        'Cannot delete category: it has child categories. Delete or reassign them first.',
      );
    }

    const productCount = await this.prisma.productCategory.count({
      where: { categoryId: id },
    });

    if (productCount > 0) {
      throw new BadRequestException(
        `Cannot delete category: ${productCount} product(s) are assigned to it.`,
      );
    }

    await this.prisma.category.delete({ where: { id } });
    return { message: 'Category deleted successfully' };
  }

  private async checkCycle(categoryId: number, newParentId: number) {
    let current = await this.prisma.category.findUnique({
      where: { id: newParentId },
    });

    while (current) {
      if (current.id === categoryId) {
        throw new BadRequestException(
          'Cannot set parent: this would create a cycle',
        );
      }
      if (!current.parentId) break;
      current = await this.prisma.category.findUnique({
        where: { id: current.parentId },
      });
    }
  }
}