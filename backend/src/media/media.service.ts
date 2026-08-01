
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMediaDto } from './dto/update-media.dto';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';

@Injectable()
export class MediaService {
  constructor(private prisma: PrismaService) {}

  async uploadFiles(files: Express.Multer.File[], userId: number) {
    const results: any[] = [];

    for (const file of files) {
      const isImage = file.mimetype.startsWith('image/');
      let width: number | undefined;
      let height: number | undefined;
      let thumbnailPath: string | undefined;
      let thumbnailUrl: string | undefined;

      if (isImage) {
        try {
          const metadata = await sharp(file.path).metadata();
          width = metadata.width;
          height = metadata.height;

          const thumbFilename = `thumb_${file.filename}`;
          const thumbPath = path.join('uploads', 'thumbnails', thumbFilename);

          await sharp(file.path)
            .resize(200, 200, { fit: 'cover' })
            .toFile(thumbPath);

          thumbnailPath = thumbPath;
          thumbnailUrl = `/uploads/thumbnails/${thumbFilename}`;
        } catch (err) {
          console.error('Thumbnail generation failed:', err);
        }
      }

      const media = await this.prisma.media.create({
        data: {
          fileName: file.originalname,
          storedPath: file.path,
          publicUrl: `/uploads/${file.filename}`,
          mimeType: file.mimetype,
          type: file.mimetype.startsWith('image/') ? 'image' : 'video',
          size: file.size,
          width: width ?? null,
          height: height ?? null,
          thumbnail: thumbnailUrl ?? null,
          uploadedById: userId,
        },
      });

      results.push(media);
    }

    return results;
  }

  async findAll(search?: string, type?: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.fileName = { contains: search, mode: 'insensitive' };
    }
    if (type) {
      where.type = type;
    }

    const [media, total] = await Promise.all([
      this.prisma.media.findMany({
        where,
        include: { uploadedBy: { select: { id: true, name: true } } },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.media.count({ where }),
    ]);

    return {
      data: media,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const media = await this.prisma.media.findUnique({
      where: { id },
      include: { uploadedBy: { select: { id: true, name: true } } },
    });
    if (!media) throw new NotFoundException('Media not found');
    return media;
  }

  async update(id: number, dto: UpdateMediaDto) {
    await this.findOne(id);
    return this.prisma.media.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: number) {
    const media = await this.findOne(id);

    // Check if media is attached to any product
    const attachedProduct = await this.prisma.productMedia.findFirst({
      where: { mediaId: id },
    });

    if (attachedProduct) {
      throw new BadRequestException(
        'Cannot delete media: it is still attached to a product. Detach it first.',
      );
    }

    // Delete physical files
    try {
      if (fs.existsSync(media.storedPath)) {
        fs.unlinkSync(media.storedPath);
      }
      if (media.thumbnail) {
        const thumbPath = media.thumbnail.replace('/uploads/thumbnails/', 'uploads/thumbnails/');
        if (fs.existsSync(thumbPath)) {
          fs.unlinkSync(thumbPath);
        }
      }
    } catch (err) {
      console.error('File deletion failed:', err);
    }

    await this.prisma.media.delete({ where: { id } });
    return { message: 'Media deleted successfully' };
  }
}