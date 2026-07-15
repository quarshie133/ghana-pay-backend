import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  ParseIntPipe,
  DefaultValuePipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  TopupDto,
  WithdrawDto,
  TransferDto,
  LinkAccountDto,
} from './dto/wallet.dto';

@ApiTags('Wallet')
@ApiBearerAuth()
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  // ─── READ ────────────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Get wallet details and linked accounts' })
  getWallet(@CurrentUser('sub') userId: string) {
    return this.walletService.getWallet(userId);
  }

  @Get('limits')
  @ApiOperation({ summary: 'Get spending limits and current usage' })
  getLimits(@CurrentUser('sub') userId: string) {
    return this.walletService.getLimits(userId);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Get aggregated wallet stats for the current month' })
  getSummary(@CurrentUser('sub') userId: string) {
    return this.walletService.getWalletSummary(userId);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'Get paginated wallet transaction history' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (default 1)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Items per page (default 15)' })
  @ApiQuery({ name: 'type', required: false, type: String, description: 'Filter: all | sent | received | bills | airtime | topup | withdrawal' })
  getTransactionHistory(
    @CurrentUser('sub') userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(15), ParseIntPipe) limit: number,
    @Query('type') type?: string,
  ) {
    return this.walletService.getTransactionHistory(userId, page, Math.min(limit, 50), type);
  }

  // ─── WRITE ───────────────────────────────────────────────────────────────

  @Post('topup')
  @ApiOperation({ summary: 'Add money to wallet from a linked account' })
  topup(@CurrentUser('sub') userId: string, @Body() dto: TopupDto, @Req() request: any) {
    const ipAddress = request.headers['x-forwarded-for'] || request.ip;
    const device = request.headers['user-agent'];
    const location = request.headers['x-device-location'] || request.headers['x-client-location'];
    const otp = dto.otp || request.headers['x-transaction-otp'];

    return this.walletService.topup(userId, dto, {
      ipAddress,
      device,
      location,
      otp,
    });
  }

  @Post('withdraw')
  @ApiOperation({ summary: 'Withdraw from wallet to a linked account' })
  withdraw(@CurrentUser('sub') userId: string, @Body() dto: WithdrawDto, @Req() request: any) {
    const ipAddress = request.headers['x-forwarded-for'] || request.ip;
    const device = request.headers['user-agent'];
    const location = request.headers['x-device-location'] || request.headers['x-client-location'];
    const otp = dto.otp || request.headers['x-transaction-otp'];

    return this.walletService.withdraw(userId, dto, {
      ipAddress,
      device,
      location,
      otp,
    });
  }

  @Post('transfer')
  @ApiOperation({ summary: 'Transfer between linked accounts' })
  transfer(@CurrentUser('sub') userId: string, @Body() dto: TransferDto, @Req() request: any) {
    const ipAddress = request.headers['x-forwarded-for'] || request.ip;
    const device = request.headers['user-agent'];
    const location = request.headers['x-device-location'] || request.headers['x-client-location'];
    const otp = dto.otp || request.headers['x-transaction-otp'];

    return this.walletService.transfer(userId, dto, {
      ipAddress,
      device,
      location,
      otp,
    });
  }

  // ─── LINKED ACCOUNTS ─────────────────────────────────────────────────────

  @Post('link-account')
  @ApiOperation({ summary: 'Link a new bank or MoMo account' })
  linkAccount(@CurrentUser('sub') userId: string, @Body() dto: LinkAccountDto) {
    return this.walletService.linkAccount(userId, dto);
  }

  @Delete('linked-accounts/:id')
  @ApiOperation({ summary: 'Unlink a bank or MoMo account' })
  unlinkAccount(
    @CurrentUser('sub') userId: string,
    @Param('id') accountId: string,
  ) {
    return this.walletService.unlinkAccount(userId, accountId);
  }

  @Patch('linked-accounts/:id/set-default')
  @ApiOperation({ summary: 'Set a linked account as the default' })
  setDefaultAccount(
    @CurrentUser('sub') userId: string,
    @Param('id') accountId: string,
  ) {
    return this.walletService.setDefaultAccount(userId, accountId);
  }
}
