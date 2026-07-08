import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('smtp.host'),
      port: this.configService.get<number>('smtp.port'),
      secure: false,
      auth: {
        user: this.configService.get<string>('smtp.user'),
        pass: this.configService.get<string>('smtp.pass'),
      },
    });
  }

  async sendOtp(to: string, name: string, otp: string): Promise<void> {
    await this.send(to, 'GhanaPay PIN Reset OTP', `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto">
        <h2 style="color:#020259">GhanaPay Password Reset</h2>
        <p>Hi ${name},</p>
        <p>Your OTP for PIN reset is:</p>
        <div style="font-size:36px;font-weight:900;color:#020259;letter-spacing:8px;padding:16px;background:#f0f4f8;border-radius:8px;text-align:center">${otp}</div>
        <p style="color:#777682">This OTP expires in 10 minutes. Do not share it with anyone.</p>
        <p style="color:#777682;font-size:12px">© 2026 GhanaPay. PCI-DSS Compliant.</p>
      </div>
    `);
  }

  async sendWarning(to: string, name: string, reason: string): Promise<void> {
    await this.send(to, 'Important Notice from GhanaPay', `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto">
        <h2 style="color:#C0392B">Account Notice</h2>
        <p>Hi ${name},</p>
        <p>You have received a warning from GhanaPay compliance team:</p>
        <blockquote style="border-left:4px solid #C0392B;padding:12px;background:#FADBD8">${reason}</blockquote>
        <p>Please contact support if you believe this is in error.</p>
      </div>
    `);
  }

  async sendStatementEmail(to: string, name: string, month: string, attachment: Buffer): Promise<void> {
    const from = this.configService.get<string>('smtp.from');
    try {
      await this.transporter.sendMail({
        from,
        to,
        subject: `Your GhanaPay Statement — ${month}`,
        html: `
          <div style="font-family:Inter,sans-serif">
            <h2 style="color:#020259">Your Statement</h2>
            <p>Hi ${name}, please find your GhanaPay statement for ${month} attached.</p>
          </div>
        `,
        attachments: [{
          filename: `GhanaPay_Statement_${month}.pdf`,
          content: attachment,
          contentType: 'application/pdf',
        }],
      });
    } catch (err) {
      this.logger.error('Failed to send statement email', err);
    }
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    const from = this.configService.get<string>('smtp.from');
    try {
      await this.transporter.sendMail({ from, to, subject, html });
      this.logger.log(`Email sent to ${to}: ${subject}`);
    } catch (err) {
      this.logger.error(`Failed to send email to ${to}`, err);
    }
  }
}
