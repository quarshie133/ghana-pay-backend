import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { TopupDto, WithdrawDto, TransferDto, LinkAccountDto } from './dto/wallet.dto';

@ApiTags('Wallet')
@ApiBearerAuth()
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get()
  @ApiOperation({ summary: 'Get wallet details and linked accounts' })
  getWallet(@CurrentUser('sub') userId: string) {
    return this.walletService.getWallet(userId);
  }

  @Get('limits')
  @ApiOperation({ summary: 'Get spending limits and usage' })
  getLimits(@CurrentUser('sub') userId: string) {
    return this.walletService.getLimits(userId);
  }

  @Post('topup')
  @ApiOperation({ summary: 'Add money from linked account' })
  topup(@CurrentUser('sub') userId: string, @Body() dto: TopupDto) {
    return this.walletService.topup(userId, dto);
  }

  @Post('withdraw')
  @ApiOperation({ summary: 'Withdraw to linked account' })
  withdraw(@CurrentUser('sub') userId: string, @Body() dto: WithdrawDto) {
    return this.walletService.withdraw(userId, dto);
  }

  @Post('transfer')
  @ApiOperation({ summary: 'Transfer between linked accounts' })
  transfer(@CurrentUser('sub') userId: string, @Body() dto: TransferDto) {
    return this.walletService.transfer(userId, dto);
  }

  @Post('link-account')
  @ApiOperation({ summary: 'Link a new bank or MoMo account' })
  linkAccount(@CurrentUser('sub') userId: string, @Body() dto: LinkAccountDto) {
    return this.walletService.linkAccount(userId, dto);
  }

  @Delete('linked-accounts/:id')
  @ApiOperation({ summary: 'Unlink an account' })
  unlinkAccount(@CurrentUser('sub') userId: string, @Param('id') accountId: string) {
    return this.walletService.unlinkAccount(userId, accountId);
  }
}
