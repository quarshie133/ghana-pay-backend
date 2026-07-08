import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth.service';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    configService: ConfigService,
    private authService: AuthService,
  ) {
    super({
      clientID: configService.get<string>('google.clientId') || 'MISSING_CLIENT_ID',
      clientSecret: configService.get<string>('google.clientSecret') || 'MISSING_CLIENT_SECRET',
      callbackURL: configService.get<string>('google.callbackUrl') || 'MISSING_CALLBACK_URL',
      scope: ['email', 'profile'],
    });
  }

  async validate(accessToken: string, refreshToken: string, profile: any, done: VerifyCallback): Promise<any> {
    const { id, emails, photos, displayName } = profile;
    const email = emails && emails.length > 0 ? emails[0].value : null;
    const avatar = photos && photos.length > 0 ? photos[0].value : null;

    if (!email) {
      return done(new UnauthorizedException('No email found in Google profile'), false);
    }

    try {
      const user = await this.authService.validateGoogleUser({
        googleId: id,
        email,
        name: displayName,
        avatar,
      });
      done(null, user);
    } catch (error) {
      done(error, false);
    }
  }
}
