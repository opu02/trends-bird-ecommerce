
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const permissions = [
  { group: 'Dashboard', actions: ['watch'] },
  { group: 'Permission', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'Role', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'User', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'Media', actions: ['watch', 'read', 'upload', 'write', 'delete'] },
  { group: 'Category', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'Brand', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'Attribute', actions: ['watch', 'create', 'read', 'update', 'delete'] },
  { group: 'Product', actions: ['watch', 'create', 'read', 'update', 'delete'] },
];

async function main() {
  console.log('Seeding...');

  // Create permission groups and permissions
  const allPermissionIds: number[] = [];

  for (const perm of permissions) {
    const group = await prisma.permissionGroup.upsert({
      where: { name: perm.group },
      update: {},
      create: { name: perm.group, description: `${perm.group} permissions` },
    });

    for (const action of perm.actions) {
      const name = `${perm.group.toLowerCase()}:${action}`;
      const p = await prisma.permission.upsert({
        where: { name },
        update: {},
        create: { name, description: `${perm.group} ${action}`, groupId: group.id },
      });
      allPermissionIds.push(p.id);
    }
  }

  console.log('Permissions created');

  // Create Super Admin role with all permissions
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'Super Admin' },
    update: {},
    create: {
      name: 'Super Admin',
      description: 'Full access to everything',
      status: true,
      permissions: {
        create: allPermissionIds.map((id) => ({ permissionId: id })),
      },
    },
  });

  console.log('Super Admin role created');

  // Create Catalog role with limited permissions
  const catalogPermissions = await prisma.permission.findMany({
    where: {
      name: {
        in: [
          'category:watch', 'category:create', 'category:read', 'category:update', 'category:delete',
          'brand:watch', 'brand:create', 'brand:read', 'brand:update', 'brand:delete',
          'attribute:watch', 'attribute:create', 'attribute:read', 'attribute:update', 'attribute:delete',
          'product:watch', 'product:create', 'product:read', 'product:update', 'product:delete',
          'media:watch', 'media:read', 'media:upload', 'media:write', 'media:delete',
          'dashboard:watch',
        ],
      },
    },
  });

  const catalogRole = await prisma.role.upsert({
    where: { name: 'Catalog Manager' },
    update: {},
    create: {
      name: 'Catalog Manager',
      description: 'Catalog access only',
      status: true,
      permissions: {
        create: catalogPermissions.map((p) => ({ permissionId: p.id })),
      },
    },
  });

  console.log('Catalog Manager role created');

  // Create Super Admin user
  const superAdminPassword = await bcrypt.hash('superadmin123', 10);
  await prisma.user.upsert({
    where: { email: 'superadmin@trendsbird.com' },
    update: {},
    create: {
      name: 'Super Admin',
      email: 'superadmin@trendsbird.com',
      password: superAdminPassword,
      active: true,
      roleId: superAdminRole.id,
    },
  });

  console.log('Super Admin user created');

  // Create Catalog user
  const catalogPassword = await bcrypt.hash('catalog123', 10);
  await prisma.user.upsert({
    where: { email: 'catalog@trendsbird.com' },
    update: {},
    create: {
      name: 'Catalog Manager',
      email: 'catalog@trendsbird.com',
      password: catalogPassword,
      active: true,
      roleId: catalogRole.id,
    },
  });

  console.log('Catalog Manager user created');
  console.log('Seeding complete!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());