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

  async sendWelcome(to: string, name: string): Promise<void> {
    await this.send(to, 'Welcome to GhanaPay! 🎉', `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;background:#f9fafb;padding:32px;border-radius:12px">
        <div style="text-align:center;margin-bottom:24px">
          <h1 style="color:#020259;font-size:28px;margin:0">Welcome to GhanaPay</h1>
          <p style="color:#6b7280;font-size:14px;margin:8px 0 0">Africa's trusted mobile money platform</p>
        </div>
        <p style="color:#374151">Hi <strong>${name}</strong>,</p>
        <p style="color:#374151">Your GhanaPay account is now active. You can:</p>
        <ul style="color:#374151;line-height:2">
          <li>💸 Send and receive money instantly</li>
          <li>📱 Pay bills and buy airtime</li>
          <li>📊 Track your spending with analytics</li>
          <li>🔒 Enjoy bank-grade security</li>
        </ul>
        <div style="margin-top:24px;padding:16px;background:#020259;border-radius:8px;text-align:center">
          <p style="color:white;margin:0;font-size:13px">© 2026 GhanaPay. PCI-DSS Compliant. All rights reserved.</p>
        </div>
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
