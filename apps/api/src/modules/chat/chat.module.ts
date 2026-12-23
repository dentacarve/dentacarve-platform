import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { CHAT_AI, createChatAi } from './chat-ai';
import { ChatAdminService } from './chat-admin.service';
import { ChatAdminController, ChatController } from './chat.controller';
import { ChatService } from './chat.service';

/** Case chat (designer ↔ doctor) with anti-leak moderation, AI check + helpers, admin review. */
@Module({
  controllers: [ChatController, ChatAdminController],
  providers: [
    {
      provide: CHAT_AI,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createChatAi(config.ANTHROPIC_API_KEY),
    },
    ChatService,
    ChatAdminService,
  ],
  exports: [ChatService],
})
export class ChatModule {}
