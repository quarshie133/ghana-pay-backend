import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get overview summary KPIs' })
  getSummary(@CurrentUser('sub') userId: string) {
    return this.analyticsService.getSummary(userId);
  }

  @Get('weekly')
  @ApiOperation({ summary: 'Get weekly bar chart data' })
  getWeeklyData(@CurrentUser('sub') userId: string) {
    return this.analyticsService.getWeeklyData(userId);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get spending by categories pie chart' })
  getCategories(@CurrentUser('sub') userId: string) {
    return this.analyticsService.getCategories(userId);
  }

  @Get('payment-methods')
  @ApiOperation({ summary: 'Get spending by payment methods pie chart' })
  getPaymentMethods(@CurrentUser('sub') userId: string) {
    return this.analyticsService.getPaymentMethods(userId);
  }

  @Get('savings-goals')
  @ApiOperation({ summary: 'Get savings goals' })
  getSavingsGoals(@CurrentUser('sub') userId: string) {
    return this.analyticsService.getSavingsGoals(userId);
  }

  @Post('savings-goals')
  @ApiOperation({ summary: 'Create a new savings goal' })
  createSavingsGoal(@CurrentUser('sub') userId: string, @Body() data: any) {
    return this.analyticsService.createSavingsGoal(userId, data);
  }
}
