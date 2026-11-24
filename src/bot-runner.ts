import 'dotenv/config';
import { getTelegramBot } from './lib/telegram/bot.ts';

async function runPollingBot() {
  const bot = getTelegramBot();
  if (!bot) {
    console.error('TELEGRAM_BOT_TOKEN is not set. Set it in your environment before running the bot.');
    process.exit(1);
  }
  console.log('Starting Selam Frame Telegram Bot (long polling mode)...');
  await bot.start({
    onStart: (botInfo) => {
      console.log(`Telegram Bot @${botInfo.username} is running.`);
    },
  });
}

runPollingBot().catch((err) => {
  console.error('Telegram bot failed to start:', err);
  process.exit(1);
});
