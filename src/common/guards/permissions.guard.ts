import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { Permission, ROLE_PERMISSIONS_MAP } from '../enums/permissions.enum';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw new ForbiddenException('User session not found');
    }

    const userRole = user.role || 'user';
    const userPermissions = ROLE_PERMISSIONS_MAP[userRole] || [];

    // Check if user has ALL required permissions (or ADMIN_ALL)
    const hasAdminAll = userPermissions.includes(Permission.ADMIN_ALL);
    if (hasAdminAll) return true;

    const hasPermissions = requiredPermissions.every((perm) =>
      userPermissions.includes(perm),
    );

    if (!hasPermissions) {
      throw new ForbiddenException('Access denied: insufficient permission level');
    }

    return true;
  }
}
