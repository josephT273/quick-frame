import { Bot, InlineKeyboard, InputFile, webhookCallback } from 'grammy';
import {
  getAdminStats,
  getAppSettings,
  getUserByTelegramId,
  listTemplates,
  upsertTelegramUser,
} from '../../db/repository.ts';

let cachedBot: Bot | null = null;

function getMiniAppUrl(): string {
  return (
    process.env.TELEGRAM_MINI_APP_URL ||
    process.env.APP_URL ||
    'https://localhost:3000'
  ).replace(/\/$/, '');
}

export function getTelegramBot(): Bot | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !token.trim()) {
    return null;
  }
  if (cachedBot) return cachedBot;

  const bot = new Bot(token.trim());

  bot.command('start', async (ctx) => {
    try {
      if (ctx.from) {
        await upsertTelegramUser({
          id: ctx.from.id,
          first_name: ctx.from.first_name,
          last_name: ctx.from.last_name,
          username: ctx.from.username,
          language_code: ctx.from.language_code,
        });
      }
      const settings = await getAppSettings();
      const miniAppUrl = getMiniAppUrl();
      const keyboard = new InlineKeyboard()
        .webApp('Open Photo Generator', miniAppUrl)
        .row()
        .text('Available Templates', 'show_templates')
        .text('Help', 'show_help');

      await ctx.reply(settings.telegramWelcomeMessage, {
        reply_markup: keyboard,
      });
    } catch (error) {
      console.error('Telegram /start handler error:', error);
      await ctx.reply('Welcome to Selam Frame. Please try again in a moment.');
    }
  });

  bot.command('app', async (ctx) => {
    const miniAppUrl = getMiniAppUrl();
    const keyboard = new InlineKeyboard().webApp('Open Photo Generator', miniAppUrl);
    await ctx.reply(
      'ፎቶዎን ለማዘጋጀት ከታች ያለውን ቁልፍ ይጫኑ።\nTap below to launch the Selam Frame photo studio.',
      { reply_markup: keyboard }
    );
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      [
        'የአጠቃቀም መመሪያ — How to Use Selam Frame',
        '',
        '1. "Open Photo Generator" የሚለውን ይጫኑ (Tap Open Photo Generator).',
        '2. ፎቶዎን ይጫኑ — ዋናው ፎቶ ሳይቆረጥና ሳይቀየር ይጠበቃል።',
        '3. ነጠላ ፎቶ (እኔም እገኛለዉ) ወይም የቡድን ፎቶ (እኛም እንገኛለን) ይምረጡ።',
        '4. ከላይ ካለው መደርደሪያ ዓርማ ወይም ምልክት ያክሉ።',
        '5. "Generate" ይጫኑና ያውርዱ ወይም ወደ Telegram ይላኩ።',
      ].join('\n')
    );
  });

  bot.command('templates', async (ctx) => {
    try {
      const all = await listTemplates();
      const single = all.filter((t) => t.category === 'SINGLE');
      const group = all.filter((t) => t.category === 'GROUP');
      const lines = [
        'Available Minimal Portrait Templates:',
        '',
        'Single Person (እኔም እገኛለዉ):',
        ...single.map((t) => `• ${t.name} — ${t.description}`),
        '',
        'Group Photograph (እኛም እንገኛለን):',
        ...group.map((t) => `• ${t.name} — ${t.description}`),
      ];
      const keyboard = new InlineKeyboard().webApp('Open Photo Generator', getMiniAppUrl());
      await ctx.reply(lines.join('\n'), { reply_markup: keyboard });
    } catch (error) {
      console.error('Telegram /templates error:', error);
      await ctx.reply('Unable to load templates right now.');
    }
  });

  bot.command('about', async (ctx) => {
    const settings = await getAppSettings();
    await ctx.reply(
      `${settings.appName} — ${settings.appTaglineAmharic}\n\nA Minimal Portrait photo composition studio for the Ethiopian Christian community. Your original photograph is preserved faithfully without AI alteration or cropping.`
    );
  });

  bot.command('admin', async (ctx) => {
    try {
      const tgId = ctx.from ? String(ctx.from.id) : '';
      const dbUser = tgId ? await getUserByTelegramId(tgId) : null;
      if (!dbUser || dbUser.role !== 'ADMIN') {
        await ctx.reply('Administrator access is restricted to authorized accounts.');
        return;
      }
      const stats = await getAdminStats();
      const keyboard = new InlineKeyboard().webApp(
        'Open Admin Dashboard',
        `${getMiniAppUrl()}/?view=admin`
      );
      await ctx.reply(
        [
          'Admin Overview:',
          `• Users: ${stats.totalUsers}`,
          `• Total Generations: ${stats.totalGenerations}`,
          `• Single Person: ${stats.singleGenerations}`,
          `• Group Photos: ${stats.groupGenerations}`,
          `• Failed Jobs: ${stats.failedJobs}`,
        ].join('\n'),
        { reply_markup: keyboard }
      );
    } catch (error) {
      console.error('Telegram /admin error:', error);
      await ctx.reply('Could not fetch admin overview.');
    }
  });

  bot.callbackQuery('show_templates', async (ctx) => {
    await ctx.answerCallbackQuery();
    const all = await listTemplates();
    const names = all.map((t) => `• ${t.name} (${t.category === 'SINGLE' ? 'Single' : 'Group'})`);
    await ctx.reply(['Available Templates:', ...names].join('\n'));
  });

  bot.callbackQuery('show_help', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      'Upload your photo inside the Mini App, choose Single or Group category, add optional church/fellowship logos from the top toolbar, and tap Generate to download or receive it here.'
    );
  });

  cachedBot = bot;
  return bot;
}

export function createTelegramWebhookMiddleware() {
  const bot = getTelegramBot();
  if (!bot) return null;
  return webhookCallback(bot, 'express', {
    secretToken: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
  });
}

/**
 * Sends a generated photograph privately to the authenticated Telegram user.
 * Uses sendDocument for full lossless fidelity when files are large, and sendPhoto
 * for standard photos under Telegram's 10MB photo limit.
 */
export async function sendGeneratedImageToTelegramUser(params: {
  telegramUserId: string;
  buffer: Buffer;
  filename: string;
  caption: string;
}): Promise<{ ok: true; method: 'photo' | 'document' } | { ok: false; error: string }> {
  const bot = getTelegramBot();
  if (!bot) {
    return {
      ok: false,
      error:
        'Telegram Bot token is not configured on the server yet. Your image is still ready to download directly.',
    };
  }

  const chatId = Number(params.telegramUserId);
  if (!Number.isFinite(chatId)) {
    return { ok: false, error: 'Invalid Telegram user chat identifier.' };
  }

  const MAX_TELEGRAM_PHOTO_BYTES = 9.5 * 1024 * 1024;
  const MAX_TELEGRAM_DOC_BYTES = 48 * 1024 * 1024;

  if (params.buffer.length > MAX_TELEGRAM_DOC_BYTES) {
    return {
      ok: false,
      error: 'Generated image exceeds Telegram 50MB upload limit. Please use direct Download.',
    };
  }

  try {
    const inputFile = new InputFile(params.buffer, params.filename);
    if (params.buffer.length <= MAX_TELEGRAM_PHOTO_BYTES) {
      await bot.api.sendPhoto(chatId, inputFile, { caption: params.caption });
      return { ok: true, method: 'photo' };
    }
    await bot.api.sendDocument(chatId, inputFile, { caption: params.caption });
    return { ok: true, method: 'document' };
  } catch (error) {
    console.error('Telegram delivery error:', error);
    return {
      ok: false,
      error:
        'Could not deliver the image via Telegram right now. Make sure you have started a chat with the bot; your generated image remains available to download.',
    };
  }
}
