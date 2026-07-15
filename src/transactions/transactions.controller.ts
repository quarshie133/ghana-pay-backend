import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TransactionsService } from './transactions.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { PaginationQuery } from '../common/utils/pagination.util';
import { CreateTransferDto, CreateBulkTransferDto, ScheduleBulkTransferDto } from './dto/transaction.dto';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'List user transactions' })
  findAll(@CurrentUser('sub') userId: string, @Query() query: PaginationQuery) {
    return this.transactionsService.findAll(userId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get transaction details' })
  findOne(@CurrentUser('sub') userId: string, @Param('id') id: string) {
    return this.transactionsService.findOne(userId, id);
  }

  @Get(':id/receipt')
  @ApiOperation({ summary: 'Get transaction receipt' })
  getReceipt(@CurrentUser('sub') userId: string, @Param('id') id: string) {
    return this.transactionsService.getReceipt(userId, id);
  }

  @Post('transfers')
  @ApiOperation({ summary: 'Send money to another GhanaPay user' })
  transfer(@CurrentUser('sub') userId: string, @Body() dto: CreateTransferDto, @Req() request: any) {
    const ipAddress = request.headers['x-forwarded-for'] || request.ip;
    const device = request.headers['user-agent'];
    const location = request.headers['x-device-location'] || request.headers['x-client-location'];
    const otp = dto.otp || request.headers['x-transaction-otp'];

    return this.transactionsService.transfer(userId, dto, {
      ipAddress,
      device,
      location,
      otp,
    });
  }

  @Get('transfers/bulk/template')
  @ApiOperation({ summary: 'Get CSV template for bulk transfers' })
  getBulkTemplate() {
    return this.transactionsService.getBulkTemplate();
  }

  @Post('transfers/bulk')
  @ApiOperation({ summary: 'Create bulk transfer batch' })
  bulkTransfer(@CurrentUser('sub') userId: string, @Body() dto: CreateBulkTransferDto) {
    return this.transactionsService.bulkTransfer(userId, dto);
  }

  @Post('transfers/bulk/schedule')
  @ApiOperation({ summary: 'Schedule bulk transfer batch' })
  scheduleBulkTransfer(@CurrentUser('sub') userId: string, @Body() dto: ScheduleBulkTransferDto) {
    return this.transactionsService.scheduleBulkTransfer(userId, dto);
  }

  @Get('transfers/bulk/:batchId')
  @ApiOperation({ summary: 'Get bulk batch details' })
  getBulkBatch(@CurrentUser('sub') userId: string, @Param('batchId') batchId: string) {
    return this.transactionsService.getBulkBatch(userId, batchId);
  }
}
