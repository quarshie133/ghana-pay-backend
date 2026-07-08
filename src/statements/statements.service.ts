import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import PDFDocument from 'pdfkit';
import * as fastcsv from 'fast-csv';
import { Transaction } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { MailService } from '../common/services/mail.service';

@Injectable()
export class StatementsService {
  private readonly logger = new Logger(StatementsService.name);

  constructor(
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private mailService: MailService,
  ) {}

  private async getTransactionsForMonth(userId: string, month: string): Promise<Transaction[]> {
    const [year, m] = month.split('-');
    const startDate = new Date(parseInt(year), parseInt(m) - 1, 1);
    const endDate = new Date(parseInt(year), parseInt(m), 0, 23, 59, 59);

    return this.transactionRepo
      .createQueryBuilder('tx')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .orderBy('tx.createdAt', 'DESC')
      .getMany();
  }

  async getStatements(userId: string) {
    // Return a list of available statement months (e.g., last 12 months)
    const statements: any[] = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthName = d.toLocaleString('default', { month: 'long', year: 'numeric' });
      statements.push({ id: monthStr, month: monthStr, name: monthName });
    }
    return statements;
  }

  async generatePdf(userId: string, month: string): Promise<Buffer> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const transactions = await this.getTransactionsForMonth(userId, month);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).text('GhanaPay Statement', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Name: ${user.name}`);
      doc.text(`Phone: ${user.phone}`);
      doc.text(`Month: ${month}`);
      doc.moveDown(2);

      // Table Header
      doc.fontSize(10).font('Helvetica-Bold');
      doc.text('Date', 50, doc.y, { continued: true, width: 100 });
      doc.text('Type', 150, doc.y, { continued: true, width: 100 });
      doc.text('Ref', 250, doc.y, { continued: true, width: 150 });
      doc.text('Amount (GHS)', 400, doc.y);
      doc.moveDown(0.5);

      // Table Body
      doc.font('Helvetica');
      transactions.forEach(tx => {
        const date = tx.createdAt.toISOString().slice(0, 10);
        doc.text(date, 50, doc.y, { continued: true, width: 100 });
        doc.text(tx.type, 150, doc.y, { continued: true, width: 100 });
        doc.text(tx.ref.substring(0, 15), 250, doc.y, { continued: true, width: 150 });
        doc.text(tx.amount.toString(), 400, doc.y);
        doc.moveDown(0.5);
      });

      if (transactions.length === 0) {
        doc.text('No transactions found for this month.', { align: 'center' });
      }

      doc.end();
    });
  }

  async generateCsv(userId: string, month: string): Promise<string> {
    const transactions = await this.getTransactionsForMonth(userId, month);
    return new Promise((resolve, reject) => {
      const data = transactions.map(tx => ({
        Date: tx.createdAt.toISOString(),
        Type: tx.type,
        Ref: tx.ref,
        Status: tx.status,
        Amount: tx.amount,
        Note: tx.note,
      }));

      fastcsv.writeToString(data, { headers: true })
        .then(resolve)
        .catch(reject);
    });
  }

  async sendEmail(userId: string, month: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.email) throw new BadRequestException('User does not have an email address configured');

    const pdfBuffer = await this.generatePdf(userId, month);
    await this.mailService.sendStatementEmail(user.email, user.name, month, pdfBuffer);
  }
}
