import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Injectable, Logger } from '@nestjs/common';
import { Server, WebSocket } from 'ws';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@WebSocketGateway({ path: '/ws' })
@Injectable()
export class WebsocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketGateway.name);
  private userSockets = new Map<string, Set<WebSocket>>();
  private socketUsers = new Map<WebSocket, string>();
  private adminSockets = new Set<WebSocket>();

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  handleConnection(client: WebSocket) {
    this.logger.log('[WebSocket] Client connection initiated');
  }

  handleDisconnect(client: WebSocket) {
    const userId = this.socketUsers.get(client);
    if (userId) {
      const sockets = this.userSockets.get(userId);
      if (sockets) {
        sockets.delete(client);
        if (sockets.size === 0) {
          this.userSockets.delete(userId);
        }
      }
      this.socketUsers.delete(client);
    }
    this.adminSockets.delete(client);
    this.logger.log(`[WebSocket] Client disconnected. Active user count: ${this.userSockets.size}`);
  }

  @SubscribeMessage('authenticate')
  handleAuthenticate(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { token: string },
  ) {
    try {
      if (!data || !data.token) {
        client.send(JSON.stringify({ event: 'error', data: { message: 'Token required' } }));
        return;
      }

      const accessSecret = this.configService.get<string>('jwt.accessSecret');
      const payload = this.jwtService.verify(data.token, { secret: accessSecret });
      const userId = payload.sub;
      const role = payload.role;

      if (!userId) {
        client.send(JSON.stringify({ event: 'error', data: { message: 'Invalid token payload' } }));
        return;
      }

      // Cleanup existing mappings for this specific socket
      this.handleDisconnect(client);

      // Register mappings
      let sockets = this.userSockets.get(userId);
      if (!sockets) {
        sockets = new Set<WebSocket>();
        this.userSockets.set(userId, sockets);
      }
      sockets.add(client);
      this.socketUsers.set(client, userId);

      if (role === 'admin') {
        this.adminSockets.add(client);
        this.logger.log(`[WebSocket] Admin authenticated successfully: ${userId}`);
      } else {
        this.logger.log(`[WebSocket] User authenticated successfully: ${userId}`);
      }

      client.send(JSON.stringify({ event: 'authenticated', data: { success: true } }));
    } catch (e) {
      this.logger.error(`[WebSocket] Authentication failed: ${e.message}`);
      client.send(JSON.stringify({ event: 'error', data: { message: 'Authentication failed' } }));
    }
  }

  sendToUser(userId: string, event: string, payload: any) {
    const sockets = this.userSockets.get(userId);
    if (sockets && sockets.size > 0) {
      const msg = JSON.stringify({ event, data: payload });
      for (const socket of sockets) {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(msg);
        }
      }
    }
  }

  broadcastToAdmins(event: string, payload: any) {
    const msg = JSON.stringify({ event, data: payload });
    for (const socket of this.adminSockets) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(msg);
      }
    }
  }

  broadcastLiveAnalytics(event: string, payload: any) {
    this.broadcastToAdmins(event, payload);
  }
}
