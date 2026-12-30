import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';
import { AuthenticatedUser, JwtAuthGuard } from './auth.guard';
import { PushService } from './push.service';

const base64url = /^[A-Za-z0-9_-]+={0,2}$/;

class SubscribeDto {
  @IsString() @MaxLength(1000) endpoint!: string;
  @IsString() @MaxLength(200) @Matches(base64url) p256dh!: string;
  @IsString() @MaxLength(100) @Matches(base64url) auth!: string;
}

class UnsubscribeDto {
  @IsString() @MaxLength(1000) endpoint!: string;
}

type PushRequest = { user: AuthenticatedUser; headers: Record<string, string | undefined> };

/** Every signed-in person manages only their own devices. */
@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('public-key') publicKey() { return this.push.publicKey(); }

  @Post('subscribe') @HttpCode(200)
  subscribe(@Req() req: PushRequest, @Body() body: SubscribeDto) { return this.push.subscribe(req.user.id, body, req.headers['user-agent']); }

  @Post('unsubscribe') @HttpCode(200)
  unsubscribe(@Req() req: PushRequest, @Body() body: UnsubscribeDto) { return this.push.unsubscribe(req.user.id, body.endpoint); }
}
