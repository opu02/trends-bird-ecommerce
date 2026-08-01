import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePermissionGroupDto } from './dto/create-permission-group.dto';
import { UpdatePermissionGroupDto } from './dto/update-permission-group.dto';

@Injectable()
export class PermissionService {
  constructor(private prisma: PrismaService) {}

  async createGroup(dto: CreatePermissionGroupDto) {
    const groupName = dto.name.trim();

    const existing = await this.prisma.permissionGroup.findUnique({
      where: { name: groupName },
    });
    if (existing) {
      throw new ConflictException(`Permission group '${groupName}' already exists`);
    }

    const actions = [...dto.actions];
    if (dto.customAction) {
      actions.push(dto.customAction.toLowerCase().replace(/\s+/g, '_'));
    }

    const group = await this.prisma.permissionGroup.create({
      data: {
        name: groupName,
        description: dto.description,
        permissions: {
          create: actions.map((action) => ({
            name: `${groupName.toLowerCase()}:${action}`,
            description: `${groupName} ${action}`,
          })),
        },
      },
      include: { permissions: true },
    });

    return group;
  }

  async findAll(search?: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const where = search
      ? { name: { contains: search, mode: 'insensitive' as const } }
      : {};

    const [groups, total] = await Promise.all([
      this.prisma.permissionGroup.findMany({
        where,
        include: { permissions: true },
        skip,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      this.prisma.permissionGroup.count({ where }),
    ]);

    return {
      data: groups,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const group = await this.prisma.permissionGroup.findUnique({
      where: { id },
      include: { permissions: true },
    });
    if (!group) throw new NotFoundException('Permission group not found');
    return group;
  }

  async updateGroup(id: number, dto: UpdatePermissionGroupDto) {
    const group = await this.findOne(id);

    if (dto.actions !== undefined) {
      const actions = [...dto.actions];
      if (dto.customAction) {
        actions.push(dto.customAction.toLowerCase().replace(/\s+/g, '_'));
      }

      const groupName = dto.name?.trim() || group.name;

      // Delete existing permissions
      await this.prisma.permission.deleteMany({
        where: { groupId: id },
      });

      // Create new permissions
      await this.prisma.permission.createMany({
        data: actions.map((action) => ({
          name: `${groupName.toLowerCase()}:${action}`,
          description: `${groupName} ${action}`,
          groupId: id,
        })),
        skipDuplicates: true,
      });
    }

    return this.prisma.permissionGroup.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description,
      },
      include: { permissions: true },
    });
  }

  async deleteGroup(id: number) {
    await this.findOne(id);

    // Cascade: delete role_permissions first, then permissions, then group
    const permissions = await this.prisma.permission.findMany({
      where: { groupId: id },
      select: { id: true },
    });

    const permissionIds = permissions.map((p) => p.id);

    await this.prisma.rolePermission.deleteMany({
      where: { permissionId: { in: permissionIds } },
    });

    await this.prisma.permission.deleteMany({
      where: { groupId: id },
    });

    await this.prisma.permissionGroup.delete({ where: { id } });

    return { message: 'Permission group deleted successfully' };
  }

  async getAllPermissionsFlat() {
    return this.prisma.permission.findMany({
      include: { group: true },
      orderBy: { name: 'asc' },
    });
  }
}