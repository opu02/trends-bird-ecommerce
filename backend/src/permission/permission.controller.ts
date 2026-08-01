
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { PermissionService } from './permission.service';
import { CreatePermissionGroupDto } from './dto/create-permission-group.dto';
import { UpdatePermissionGroupDto } from './dto/update-permission-group.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/permission.decorator';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('permissions')
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Post('groups')
  @RequirePermission('permission:create')
  createGroup(@Body() dto: CreatePermissionGroupDto) {
    return this.permissionService.createGroup(dto);
  }

  @Get('groups')
  @RequirePermission('permission:read')
  findAll(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.permissionService.findAll(
      search,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 10,
    );
  }

  @Get('groups/:id')
  @RequirePermission('permission:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.permissionService.findOne(id);
  }

  @Patch('groups/:id')
  @RequirePermission('permission:update')
  updateGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePermissionGroupDto,
  ) {
    return this.permissionService.updateGroup(id, dto);
  }

  @Delete('groups/:id')
  @RequirePermission('permission:delete')
  deleteGroup(@Param('id', ParseIntPipe) id: number) {
    return this.permissionService.deleteGroup(id);
  }

  @Get('all')
  @RequirePermission('permission:read')
  getAllFlat() {
    return this.permissionService.getAllPermissionsFlat();
  }
}