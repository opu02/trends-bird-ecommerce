import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { PermissionModule } from './permission/permission.module';
import { RoleModule } from './role/role.module';
import { UserModule } from './user/user.module';
import { MediaModule } from './media/media.module';
import { CategoryModule } from './category/category.module';
import { BrandModule } from './brand/brand.module';
import { AttributeModule } from './attribute/attribute.module';
import { ProductModule } from './product/product.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    PermissionModule,
    RoleModule,
    UserModule,
    MediaModule,
    CategoryModule,
    BrandModule,
    AttributeModule,
    ProductModule,
  ],
})
export class AppModule {}