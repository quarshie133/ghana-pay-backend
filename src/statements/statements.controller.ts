import { Controller, Get, Param, Post, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import type { Response } from 'express';
import { StatementsService } from './statements.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Statements')
@ApiBearerAuth()
@Controller('statements')
export class StatementsController {
  constructor(private readonly statementsService: StatementsService) {}

  @Get()
  @ApiOperation({ summary: 'Get list of available statement months' })
  getStatements(@CurrentUser('sub') userId: string) {
    return this.statementsService.getStatements(userId);
  }

  @Get(':month')
  @ApiOperation({ summary: 'Get statement overview for a month (YYYY-MM)' })
  getStatementData(@CurrentUser('sub') userId: string, @Param('month') month: string) {
    return { month, status: 'available' }; // Extendable logic
  }

  @Get(':month/pdf')
  @ApiOperation({ summary: 'Download statement as PDF' })
  async downloadPdf(
    @CurrentUser('sub') userId: string,
    @Param('month') month: string,
    @Res() res: Response,
  ) {
    const buffer = await this.statementsService.generatePdf(userId, month);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="GhanaPay_Statement_${month}.pdf"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Get(':month/csv')
  @ApiOperation({ summary: 'Download statement as CSV' })
  async downloadCsv(
    @CurrentUser('sub') userId: string,
    @Param('month') month: string,
    @Res() res: Response,
  ) {
    const csvStr = await this.statementsService.generateCsv(userId, month);
    res.set({
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="GhanaPay_Statement_${month}.csv"`,
    });
    res.send(csvStr);
  }

  @Post(':month/email')
  @ApiOperation({ summary: 'Send statement PDF to user email' })
  sendEmail(@CurrentUser('sub') userId: string, @Param('month') month: string) {
    return this.statementsService.sendEmail(userId, month);
  }
}
