import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    const rawHost = this.configService.get<string>('SMTP_HOST') || 'smtp.gmail.com';
    const host = rawHost.trim();
    const port = Number((this.configService.get<string>('SMTP_PORT') || '587').toString().trim());
    const user = (this.configService.get<string>('SMTP_USER') || '').trim();
    const pass = (this.configService.get<string>('SMTP_PASS') || '').trim();

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass,
      },
    });
  }

  async sendVerificationOtp(email: string, otp: string, name?: string): Promise<boolean> {
    const from = this.configService.get<string>('SMTP_FROM') || '"Arena Judge System" <noreply@arena.com>';
    const recipientName = name || 'Thí sinh';

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff; color: #1f2937;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; padding: 12px; background: linear-gradient(135deg, #f97316, #dc2626); border-radius: 16px; color: #ffffff; font-weight: 800; font-size: 20px; letter-spacing: 1px; box-shadow: 0 4px 10px rgba(249, 115, 22, 0.2);">
            ARENA JUDGE
          </div>
        </div>
        <h2 style="font-size: 20px; font-weight: 700; text-align: center; margin-bottom: 12px; color: #111827;">
          XÁC THỰC TÀI KHOẢN ĐĂNG KÝ
        </h2>
        <p style="font-size: 14px; line-height: 1.5; margin-bottom: 20px; color: #4b5563;">
          Xin chào <strong>${recipientName}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.5; margin-bottom: 20px; color: #4b5563;">
          Cảm ơn bạn đã đăng ký tài khoản trên hệ thống đấu trường lập trình <strong>Arena Judge</strong>. Vui lòng sử dụng mã xác thực OTP dưới đây để hoàn tất kích hoạt tài khoản:
        </p>
        <div style="background-color: #f9fafb; border: 1px dashed #d1d5db; border-radius: 8px; padding: 16px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #ea580c;">
            ${otp}
          </span>
          <p style="font-size: 11px; color: #6b7280; margin-top: 8px; margin-bottom: 0;">
            Mã OTP này có hiệu lực trong vòng <strong>10 phút</strong>.
          </p>
        </div>
        <p style="font-size: 12px; line-height: 1.5; color: #9ca3af; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 16px; margin-top: 24px;">
          Đây là email tự động. Vui lòng không trả lời thư này.<br>
          © 2026 Arena Judge System. Bảo lưu mọi quyền.
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject: `[Arena Judge] Mã xác thực OTP của bạn: ${otp}`,
        html: htmlContent,
      });
      this.logger.log(`Sent verification OTP to ${email}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${email}:`, error);
      return false;
    }
  }
}
