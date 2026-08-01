import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class RoleService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateRoleDto) {
    const existing = await this.prisma.role.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new ConflictException(`Role '${dto.name}' already exists`);
    }

    return this.prisma.role.create({
      data: {
        name: dto.name,
        description: dto.description,
        status: dto.status ?? true,
        permissions: dto.permissionIds
          ? { create: dto.permissionIds.map((id) => ({ permissionId: id })) }
          : undefined,
      },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
  }

  async findAll(search?: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const where = search
      ? { name: { contains: search, mode: 'insensitive' as const } }
      : {};

    const [roles, total] = await Promise.all([
      this.prisma.role.findMany({
        where,
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { users: true } },
        },
        skip,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      this.prisma.role.count({ where }),
    ]);

    return {
      data: roles,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async update(id: number, dto: UpdateRoleDto) {
    await this.findOne(id);

    // Guard: prevent stripping role:update from the only role that has it
    if (dto.permissionIds !== undefined) {
      const roleUpdatePermission = await this.prisma.permission.findUnique({
        where: { name: 'role:update' },
      });

      if (roleUpdatePermission) {
        const currentlyHasRoleUpdate = await this.prisma.rolePermission.findFirst({
          where: { roleId: id, permissionId: roleUpdatePermission.id },
        });

        const newWillHaveRoleUpdate = dto.permissionIds.includes(roleUpdatePermission.id);

        if (currentlyHasRoleUpdate && !newWillHaveRoleUpdate) {
          // Check if any other role has role:update
          const otherRolesWithRoleUpdate = await this.prisma.rolePermission.count({
            where: {
              permissionId: roleUpdatePermission.id,
              roleId: { not: id },
            },
          });

          if (otherRolesWithRoleUpdate === 0) {
            throw new BadRequestException(
              'Cannot remove role:update from the only role that has it',
            );
          }
        }
      }

      // Replace permissions
      await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });

      if (dto.permissionIds.length > 0) {
        await this.prisma.rolePermission.createMany({
          data: dto.permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
          skipDuplicates: true,
        });
      }
    }

    return this.prisma.role.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        status: dto.status,
      },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
  }

  async remove(id: number) {
    const role = await this.findOne(id);

    if (role._count.users > 0) {
      throw new BadRequestException(
        `Cannot delete role: ${role._count.users} user(s) still hold this role`,
      );
    }

    await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });
    await this.prisma.role.delete({ where: { id } });

    return { message: 'Role deleted successfully' };
  }

  async grantAll(id: number) {
    await this.findOne(id);

    const allPermissions = await this.prisma.permission.findMany({
      select: { id: true },
    });

    await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });

    await this.prisma.rolePermission.createMany({
      data: allPermissions.map((p) => ({ roleId: id, permissionId: p.id })),
      skipDuplicates: true,
    });

    return this.findOne(id);
  }
}