import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';
import type { PaginationQuery } from '../common/utils/pagination.util';
import { ActionNoteDto, UserWarningDto, FraudResolutionDto } from './dto/admin.dto';

@ApiTags('Admin Console')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Dashboard overview KPIs' })
  getOverview() {
    return this.adminService.getOverview();
  }

  // --- USERS ---
  @Get('users')
  @ApiOperation({ summary: 'List users' })
  getUsers(@Query() query: PaginationQuery) {
    return this.adminService.getUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get user details' })
  getUser(@Param('id') id: string) {
    return this.adminService.getUser(id);
  }

  @Put('users/:id/suspend')
  @ApiOperation({ summary: 'Suspend user' })
  suspendUser(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: ActionNoteDto) {
    return this.adminService.suspendUser(adminId, id, dto);
  }

  @Put('users/:id/restore')
  @ApiOperation({ summary: 'Restore user' })
  restoreUser(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: ActionNoteDto) {
    return this.adminService.restoreUser(adminId, id, dto);
  }

  @Post('users/:id/warning')
  @ApiOperation({ summary: 'Send formal warning to user' })
  warnUser(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: UserWarningDto) {
    return this.adminService.warnUser(adminId, id, dto);
  }

  // --- KYC ---
  @Get('kyc')
  @ApiOperation({ summary: 'List KYC applications' })
  getKycApplications(@Query() query: PaginationQuery) {
    return this.adminService.getKycApplications(query);
  }

  @Post('kyc/:id/approve')
  @ApiOperation({ summary: 'Approve KYC' })
  approveKyc(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: ActionNoteDto) {
    return this.adminService.approveKyc(adminId, id, dto);
  }

  @Post('kyc/:id/reject')
  @ApiOperation({ summary: 'Reject KYC' })
  rejectKyc(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: ActionNoteDto) {
    return this.adminService.rejectKyc(adminId, id, dto);
  }

  // --- TRANSACTIONS ---
  @Get('transactions')
  @ApiOperation({ summary: 'List all platform transactions' })
  getTransactions(@Query() query: PaginationQuery) {
    return this.adminService.getTransactions(query);
  }

  @Post('transactions/:id/flag')
  @ApiOperation({ summary: 'Flag transaction manually' })
  flagTransaction(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: ActionNoteDto) {
    return this.adminService.flagTransaction(adminId, id, dto);
  }

  // --- FRAUD ---
  @Get('fraud')
  @ApiOperation({ summary: 'List fraud alerts' })
  getFraudAlerts(@Query() query: PaginationQuery) {
    return this.adminService.getFraudAlerts(query);
  }

  @Post('fraud/:id/resolve')
  @ApiOperation({ summary: 'Resolve fraud alert' })
  resolveFraudAlert(@CurrentUser('sub') adminId: string, @Param('id') id: string, @Body() dto: FraudResolutionDto) {
    return this.adminService.resolveFraudAlert(adminId, id, dto);
  }
}
