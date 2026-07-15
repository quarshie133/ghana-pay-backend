import { Body, Controller, Delete, Get, Param, Put, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePinDto } from './dto/change-pin.dto';
import {
  UpdateSettingsDto,
  UpdateNotificationsDto,
  UpdatePrivacyDto,
} from './dto/update-settings.dto';

@ApiTags('User Profile')
@ApiBearerAuth()
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get my profile, wallet, and limits' })
  getMe(@CurrentUser('sub') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Get('lookup')
  @ApiOperation({ summary: 'Lookup recipient details by phone' })
  lookup(@Query('phone') phone: string) {
    return this.usersService.lookupByPhone(phone);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Update profile (name, phone, email)' })
  updateProfile(@CurrentUser('sub') userId: string, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(userId, dto);
  }

  @Put('change-pin')
  @ApiOperation({ summary: 'Change transaction PIN' })
  changePin(@CurrentUser('sub') userId: string, @Body() dto: ChangePinDto) {
    return this.usersService.changePin(userId, dto);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update biometrics and 2FA settings' })
  updateSettings(@CurrentUser('sub') userId: string, @Body() dto: UpdateSettingsDto) {
    return this.usersService.updateSettings(userId, dto);
  }

  @Put('notifications')
  @ApiOperation({ summary: 'Update notification preferences' })
  updateNotifications(@CurrentUser('sub') userId: string, @Body() dto: UpdateNotificationsDto) {
    return this.usersService.updateNotifications(userId, dto);
  }

  @Put('privacy')
  @ApiOperation({ summary: 'Update privacy settings' })
  updatePrivacy(@CurrentUser('sub') userId: string, @Body() dto: UpdatePrivacyDto) {
    return this.usersService.updatePrivacy(userId, dto);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions' })
  getSessions(@CurrentUser('sub') userId: string) {
    return this.usersService.getSessions(userId);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Revoke a session' })
  revokeSession(@CurrentUser('sub') userId: string, @Param('id') sessionId: string) {
    return this.usersService.revokeSession(userId, sessionId);
  }
}
