import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BillsService } from './bills.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { PaginationQuery } from '../common/utils/pagination.util';
import { ValidateBillDto, PayBillDto } from './dto/bill.dto';

@ApiTags('Bill Payments')
@ApiBearerAuth()
@Controller('bills')
export class BillsController {
  constructor(private readonly billsService: BillsService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Get available bill categories and providers' })
  getCategories() {
    return this.billsService.getCategories();
  }

  @Post('validate')
  @ApiOperation({ summary: 'Validate a bill account number' })
  validateBill(@Body() dto: ValidateBillDto) {
    return this.billsService.validateBill(dto);
  }

  @Post('pay')
  @ApiOperation({ summary: 'Pay a bill or buy airtime' })
  payBill(@CurrentUser('sub') userId: string, @Body() dto: PayBillDto, @Req() request: any) {
    const ipAddress = request.headers['x-forwarded-for'] || request.ip;
    const device = request.headers['user-agent'];
    const location = request.headers['x-device-location'] || request.headers['x-client-location'];
    const otp = dto.otp || request.headers['x-transaction-otp'];

    return this.billsService.payBill(userId, dto, {
      ipAddress,
      device,
      location,
      otp,
    });
  }

  @Get('history')
  @ApiOperation({ summary: 'Get bill payment history' })
  getHistory(@CurrentUser('sub') userId: string, @Query() query: PaginationQuery) {
    return this.billsService.getHistory(userId, query);
  }
}
