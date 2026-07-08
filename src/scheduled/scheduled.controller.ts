import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ScheduledService } from './scheduled.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateScheduleDto, UpdateScheduleDto } from './dto/scheduled.dto';

@ApiTags('Scheduled Payments')
@ApiBearerAuth()
@Controller('scheduled')
export class ScheduledController {
  constructor(private readonly scheduledService: ScheduledService) {}

  @Get()
  @ApiOperation({ summary: 'List user scheduled payments' })
  findAll(@CurrentUser('sub') userId: string) {
    return this.scheduledService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a scheduled payment' })
  create(@CurrentUser('sub') userId: string, @Body() dto: CreateScheduleDto) {
    return this.scheduledService.create(userId, dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a scheduled payment' })
  update(@CurrentUser('sub') userId: string, @Param('id') id: string, @Body() dto: UpdateScheduleDto) {
    return this.scheduledService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a scheduled payment' })
  remove(@CurrentUser('sub') userId: string, @Param('id') id: string) {
    return this.scheduledService.remove(userId, id);
  }
}
