import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateProductDto) {
    if (dto.hasVariants && dto.price !== undefined) {
      throw new BadRequestException('Variable products cannot have a price. Set price on variants.');
    }
    if (!dto.hasVariants && dto.variants && dto.variants.length > 0) {
      throw new BadRequestException('Simple products cannot have variants.');
    }
    if (dto.salePrice !== undefined && dto.price !== undefined && dto.salePrice > dto.price) {
      throw new BadRequestException('Sale price cannot exceed price.');
    }

    const existingSlug = await this.prisma.product.findUnique({
      where: { slug: dto.slug },
    });
    if (existingSlug) throw new ConflictException('Slug already exists');

    if (dto.sku) {
      const existingSku = await this.prisma.product.findUnique({
        where: { sku: dto.sku },
      });
      if (existingSku) throw new ConflictException('SKU already exists');
    }

    if (dto.variants && dto.variants.length > 0) {
      const skus = dto.variants.map((v) => v.sku);
      const uniqueSkus = new Set(skus);
      if (skus.length !== uniqueSkus.size) {
        throw new BadRequestException('Duplicate variant SKUs found');
      }

      for (const sku of skus) {
        const existing = await this.prisma.productVariant.findUnique({ where: { sku } });
        if (existing) throw new ConflictException(`Variant SKU '${sku}' already exists`);
      }

      const combinations = dto.variants.map((v) =>
        [...v.attributeValueIds].sort().join(','),
      );
      const uniqueCombinations = new Set(combinations);
      if (combinations.length !== uniqueCombinations.size) {
        throw new BadRequestException('Two variants have identical attribute combinations');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: dto.name,
          slug: dto.slug,
          sku: dto.sku,
          shortDescription: dto.shortDescription,
          longDescription: dto.longDescription,
          hasVariants: dto.hasVariants,
          price: dto.price,
          salePrice: dto.salePrice,
          stock: dto.stock,
          stockStatus: dto.stock !== undefined ? (dto.stock > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK') : null,
          weight: dto.weight,
          active: dto.active ?? true,
          featured: dto.featured ?? false,
          sortOrder: dto.sortOrder ?? 0,
          brandId: dto.brandId,
        },
      });

      if (dto.categoryIds && dto.categoryIds.length > 0) {
        await tx.productCategory.createMany({
          data: dto.categoryIds.map((categoryId) => ({
            productId: product.id,
            categoryId,
          })),
        });
      }

      if (dto.attributeIds && dto.attributeIds.length > 0) {
        await tx.productAttribute.createMany({
          data: dto.attributeIds.map((attributeId) => ({
            productId: product.id,
            attributeId,
          })),
        });
      }

      if (dto.variants && dto.variants.length > 0) {
        for (const variant of dto.variants) {
          if (variant.salePrice !== undefined && variant.salePrice > variant.price) {
            throw new BadRequestException(`Variant SKU '${variant.sku}': sale price cannot exceed price`);
          }

          const createdVariant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: variant.sku,
              price: variant.price,
              salePrice: variant.salePrice,
              stock: variant.stock ?? 0,
              stockStatus: (variant.stock ?? 0) > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
              lowStockThreshold: variant.lowStockThreshold,
              weight: variant.weight,
              active: variant.active ?? true,
            },
          });

          if (variant.attributeValueIds && variant.attributeValueIds.length > 0) {
            for (const avId of variant.attributeValueIds) {
              const av = await tx.attributeValue.findUnique({ where: { id: avId } });
              if (!av) throw new BadRequestException(`Attribute value ${avId} does not exist`);
            }

            await tx.variantAttributeValue.createMany({
              data: variant.attributeValueIds.map((attributeValueId) => ({
                variantId: createdVariant.id,
                attributeValueId,
              })),
            });
          }
        }
      }

      if (dto.media && dto.media.length > 0) {
        const thumbnails = dto.media.filter((m) => m.isThumbnail);
        if (thumbnails.length > 1) {
          throw new BadRequestException('Only one thumbnail allowed per product');
        }

        await tx.productMedia.createMany({
          data: dto.media.map((m) => ({
            mediaId: m.mediaId,
            productId: product.id,
            variantId: m.variantId,
            attributeValueId: m.attributeValueId,
            isThumbnail: m.isThumbnail ?? false,
            isGallery: m.isGallery ?? false,
            sortOrder: m.sortOrder ?? 0,
          })),
        });
      }

      return tx.product.findUnique({
        where: { id: product.id },
        include: {
          categories: { include: { category: true } },
          brand: true,
          media: { include: { media: true } },
          variants: { include: { attributeValues: { include: { attributeValue: true } } } },
          attributes: { include: { attribute: true } },
        },
      });
    });
  }

  async findAll(
    search?: string,
    categoryId?: number,
    brandId?: number,
    active?: boolean,
    page = 1,
    limit = 10,
  ) {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (categoryId) {
      where.categories = { some: { categoryId } };
    }
    if (brandId) where.brandId = brandId;
    if (active !== undefined) where.active = active;

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          brand: true,
          categories: { include: { category: true } },
          media: {
            where: { isThumbnail: true },
            include: { media: true },
            take: 1,
          },
          variants: { select: { price: true, salePrice: true } },
        },
        skip,
        take: limit,
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: products,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        categories: { include: { category: true } },
        brand: true,
        media: { include: { media: true } },
        variants: {
          include: {
            attributeValues: { include: { attributeValue: { include: { attribute: true } } } },
            media: { include: { media: true } },
          },
        },
        attributes: { include: { attribute: true } },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(id: number, dto: UpdateProductDto) {
    await this.findOne(id);

    if (dto.salePrice !== undefined && dto.price !== undefined && dto.salePrice > dto.price) {
      throw new BadRequestException('Sale price cannot exceed price');
    }

    if (dto.slug) {
      const existing = await this.prisma.product.findUnique({ where: { slug: dto.slug } });
      if (existing && existing.id !== id) throw new ConflictException('Slug already exists');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.categoryIds !== undefined) {
        await tx.productCategory.deleteMany({ where: { productId: id } });
        if (dto.categoryIds.length > 0) {
          await tx.productCategory.createMany({
            data: dto.categoryIds.map((categoryId) => ({ productId: id, categoryId })),
          });
        }
      }

      if (dto.media !== undefined) {
        await tx.productMedia.deleteMany({ where: { productId: id } });
        if (dto.media.length > 0) {
          const thumbnails = dto.media.filter((m) => m.isThumbnail);
          if (thumbnails.length > 1) {
            throw new BadRequestException('Only one thumbnail allowed per product');
          }
          await tx.productMedia.createMany({
            data: dto.media.map((m) => ({
              mediaId: m.mediaId,
              productId: id,
              variantId: m.variantId,
              attributeValueId: m.attributeValueId,
              isThumbnail: m.isThumbnail ?? false,
              isGallery: m.isGallery ?? false,
              sortOrder: m.sortOrder ?? 0,
            })),
          });
        }
      }

      return tx.product.update({
        where: { id },
        data: {
          name: dto.name,
          slug: dto.slug,
          sku: dto.sku,
          shortDescription: dto.shortDescription,
          longDescription: dto.longDescription,
          price: dto.price,
          salePrice: dto.salePrice,
          stock: dto.stock,
          weight: dto.weight,
          active: dto.active,
          featured: dto.featured,
          sortOrder: dto.sortOrder,
          brandId: dto.brandId,
        },
        include: {
          categories: { include: { category: true } },
          brand: true,
          media: { include: { media: true } },
          variants: { include: { attributeValues: { include: { attributeValue: true } } } },
          attributes: { include: { attribute: true } },
        },
      });
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    await this.prisma.$transaction(async (tx) => {
      await tx.variantAttributeValue.deleteMany({
        where: { variant: { productId: id } },
      });
      await tx.productMedia.deleteMany({ where: { productId: id } });
      await tx.productVariant.deleteMany({ where: { productId: id } });
      await tx.productCategory.deleteMany({ where: { productId: id } });
      await tx.productAttribute.deleteMany({ where: { productId: id } });
      await tx.product.delete({ where: { id } });
    });

    return { message: 'Product deleted successfully' };
  }
}